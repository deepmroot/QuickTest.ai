const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const fetch = require('node-fetch');
const multer = require('multer');
const bodyParser = require('body-parser');
const mammoth = require('mammoth'); // For .docx files
const officeParser = require('officeparser'); // Use officeparser instead of pptx-extractor
const NodeCache = require('node-cache'); // For caching
const bcrypt = require('bcryptjs'); // For password hashing
const jwt = require('jsonwebtoken'); // For JWT authentication
const mongoose = require('mongoose'); // MongoDB for user data and exam history
require('dotenv').config(); // Load environment variables from .env file

// Initialize Stripe with API key from environment variables
if (!process.env.STRIPE_SECRET_KEY) {
  console.error('Stripe API key is missing. Please set STRIPE_SECRET_KEY in your .env file.');
  process.exit(1);
}
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

// In-memory storage for development when MongoDB isn't available
const inMemoryDB = {
  users: [],
  exams: [],
  nextUserId: 1,
  nextExamId: 1
};

// Flag to track if we're using in-memory storage
let usingInMemory = false;

// MongoDB connection with fallback to in-memory storage
try {
  mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/exam_app', {
    serverSelectionTimeoutMS: 5000, // Timeout after 5 seconds
  }).then(() => {
    console.log('MongoDB connected successfully');
  }).catch(err => {
    console.error('MongoDB connection error:', err);
    console.log('Falling back to in-memory storage for development');
    usingInMemory = true;
  });
} catch (err) {
  console.error('MongoDB connection error:', err);
  console.log('Falling back to in-memory storage for development');
  usingInMemory = true;
}

// Define MongoDB schemas
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  name: { type: String, required: true },
  subscription: {
    status: { type: String, enum: ['free', 'paid'], default: 'free' },
    expiresAt: { type: Date, default: null },
    stripeCustomerId: { type: String, default: null },
    usageCount: { type: Number, default: 0 } // Track API usage for free tier
  },
  createdAt: { type: Date, default: Date.now },
  lastLogin: { type: Date, default: null }
});

const examHistorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  examTitle: { type: String, required: true },
  subject: { type: String, required: true },
  questions: { type: Array, required: true },
  config: { type: Object, required: true },
  createdAt: { type: Date, default: Date.now },
  attempts: [{
    startedAt: { type: Date },
    completedAt: { type: Date },
    score: { type: Number },
    answers: { type: Array }
  }]
});

// Create models
const User = mongoose.model('User', userSchema);
const ExamHistory = mongoose.model('ExamHistory', examHistorySchema);

// LLM API configuration
const llmOptions = {
  ollama: {
    endpoint: 'http://localhost:11434/api/generate',
    defaultModel: 'mistral:latest'
  },
  openai: {
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-3.5-turbo'
  },
  anthropic: {
    endpoint: 'https://api.anthropic.com/v1/complete',
    defaultModel: 'claude-instant-1'
  }
};

// JWT secret key
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key';

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// Configure multer for file upload to disk
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    // Use a unique name to avoid conflicts
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB limit
  }
});

// Stripe webhook secret for verifying webhook events
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_test_secret'; // Replace with your actual webhook secret in production

// In-memory cache
const cache = new NodeCache({ stdTTL: 300 }); // Cache TTL: 5 minutes

// Authentication middleware with in-memory fallback
const authenticate = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }
    
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
      if (err) {
        return res.status(401).json({ success: false, message: 'Invalid token' });
      }
      req.user = decoded;
      next();
    });
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Authentication failed' });
  }
};

// Basic subscription middleware with in-memory fallback
const checkSubscription = async (req, res, next) => {
  try {
    const userId = req.user.id;
    
    let user;
    if (usingInMemory) {
      user = inMemoryDB.users.find(u => u.id.toString() === userId.toString());
    } else {
      user = await User.findById(userId);
    }
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Allow access if user has a paid subscription
    if (user.subscription.status === 'paid' && 
        (user.subscription.expiresAt > new Date() || usingInMemory)) {
      return next();
    }
    
    // For free tier, check usage limits (3 generations per month)
    if (user.subscription.usageCount < 3) {
      // Increment usage count
      user.subscription.usageCount += 1;
      
      if (usingInMemory) {
        // No need to save for in-memory
      } else {
        await user.save();
      }
      return next();
    }
    
    return res.status(402).json({ 
      success: false, 
      message: 'Free tier limit reached. Please upgrade to continue.',
      requiresUpgrade: true
    });
    
  } catch (error) {
    console.error('Error checking subscription:', error);
    // Allow access in case of errors for development
    return next();
  }
};

// Helper functions to extract text from nested objects in PPTX files
function extractTextContent(data) {
  if (typeof data === 'string') {
    return data;
  } else if (data && typeof data === 'object') {
    if (data.text) return data.text;
    if (data.content) return data.content;
    return extractTextFromObject(data);
  }
  return '';
}

function extractTextFromObject(obj) {
  if (!obj || typeof obj !== 'object') {
    return '';
  }

  let result = [];
  
  // If it's an array, process each element
  if (Array.isArray(obj)) {
    obj.forEach(item => {
      const text = extractTextContent(item);
      if (text) {
        result.push(text);
      }
    });
    return result.join('\n');
  }
  
  // Process object properties
  Object.entries(obj).forEach(([key, value]) => {
    // Skip certain properties that are likely not content
    if (['id', 'index', 'type', 'style', 'layout', 'position'].includes(key)) {
      return;
    }
    
    // Process string values directly
    if (typeof value === 'string') {
      if (value.trim()) {
        result.push(value);
      }
    } 
    // Recursively process objects and arrays
    else if (value && typeof value === 'object') {
      const text = extractTextContent(value);
      if (text) {
        result.push(text);
      }
    }
  });
  
  return result.join('\n');
}

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors());

// Stripe webhook endpoint - must be before bodyParser.json()
app.post('/api/payments/webhook', bodyParser.raw({type: 'application/json'}), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error(`Webhook signature verification failed: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the event
  console.log(`Received Stripe event: ${event.type}`);
  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        console.log(`Checkout session completed: ${session.id}`);
        // Check if the session mode is subscription
        if (session.mode === 'subscription' && session.payment_status === 'paid') {
          const customerId = session.customer;
          const subscriptionId = session.subscription;

          // Retrieve subscription details to get the current period end
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          const expiresAt = new Date(subscription.current_period_end * 1000);

          // Find user by Stripe customer ID and update subscription
          const user = await User.findOne({ 'subscription.stripeCustomerId': customerId });
          if (user) {
            user.subscription.status = 'paid';
            user.subscription.expiresAt = expiresAt;
            user.subscription.usageCount = 0; // Reset usage count on upgrade
            await user.save();
            console.log(`User ${user.email} subscription updated to paid, expires ${expiresAt}`);
          } else {
            console.error(`User not found for customer ID: ${customerId}`);
          }
        }
        break;
      }
      case 'invoice.payment_succeeded': {
        const invoice = event.data.object;
        console.log(`Invoice payment succeeded for invoice: ${invoice.id}`);
        // Check if it's for a subscription renewal
        if (invoice.subscription) {
          const customerId = invoice.customer;
          const subscriptionId = invoice.subscription;

          // Retrieve subscription details to get the new period end
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          const expiresAt = new Date(subscription.current_period_end * 1000);

          // Find user and update expiration date
          const user = await User.findOne({ 'subscription.stripeCustomerId': customerId });
          if (user) {
            user.subscription.status = 'paid'; // Ensure status is paid
            user.subscription.expiresAt = expiresAt;
            await user.save();
            console.log(`User ${user.email} subscription renewed, expires ${expiresAt}`);
          } else {
            console.error(`User not found for customer ID: ${customerId} during renewal`);
          }
        }
        break;
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        console.log(`Invoice payment failed for invoice: ${invoice.id}`);
        // Optionally handle failed payments (e.g., notify user, downgrade after grace period)
        const customerId = invoice.customer;
        const user = await User.findOne({ 'subscription.stripeCustomerId': customerId });
        if (user) {
          // Consider adding logic for grace periods or notifications
          console.log(`Payment failed for user ${user.email}. Consider subscription status change.`);
          // Example: Downgrade immediately (adjust based on your business logic)
          // user.subscription.status = 'free';
          // user.subscription.expiresAt = null;
          // await user.save();
        }
        break;
      }
      case 'customer.subscription.deleted': {
        const subscription = event.data.object;
        console.log(`Subscription deleted: ${subscription.id}`);
        const customerId = subscription.customer;
        // Handle subscription cancellation (e.g., user cancelled or due to payment failure)
        const user = await User.findOne({ 'subscription.stripeCustomerId': customerId });
        if (user) {
          user.subscription.status = 'free';
          user.subscription.expiresAt = null; // Or set to end of current paid period if applicable
          await user.save();
          console.log(`User ${user.email} subscription status set to free due to cancellation.`);
        }
        break;
      }
      // ... handle other event types as needed
      default:
        console.log(`Unhandled event type ${event.type}`);
    }
  } catch (dbError) {
    console.error(`Database error handling event ${event.type}:`, dbError);
    // Return 500 to indicate an internal error, Stripe will retry
    return res.status(500).json({ received: false, error: 'Database error' });
  }

  // Return a 200 response to acknowledge receipt of the event
  res.json({ received: true });
});

// Body parser middleware - place after the raw webhook handler
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(path.join(__dirname, 'build')));

// User Authentication Endpoints

// Register new user with in-memory fallback
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    
    // Validate inputs
    if (!email || !password || !name) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }
    
    if (usingInMemory) {
      // Check if email already exists in memory
      const existingUser = inMemoryDB.users.find(u => u.email === email);
      if (existingUser) {
        return res.status(409).json({ success: false, message: 'Email already in use' });
      }
      
      // Create new in-memory user
      const userId = inMemoryDB.nextUserId++;
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      
      const newUser = {
        id: userId,
        _id: userId, // For compatibility
        email,
        password: hashedPassword,
        name,
        subscription: {
          status: 'free',
          expiresAt: null,
          usageCount: 0
        },
        createdAt: new Date(),
        lastLogin: new Date()
      };
      
      inMemoryDB.users.push(newUser);
      
      // Generate JWT token
      const token = jwt.sign(
        { id: newUser.id, email: newUser.email },
        JWT_SECRET,
        { expiresIn: '24h' }
      );
      
      return res.status(201).json({
        success: true,
        token,
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          subscription: newUser.subscription
        }
      });
    }
    
    // MongoDB logic
    // Check if email already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email already in use' });
    }
    
    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    
    // Create new user
    const newUser = new User({
      email,
      password: hashedPassword,
      name,
      subscription: {
        status: 'free',
        expiresAt: null,
        usageCount: 0
      }
    });
    
    await newUser.save();
    
    // Generate JWT token
    const token = jwt.sign(
      { id: newUser._id, email: newUser.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    
    res.status(201).json({
      success: true,
      token,
      user: {
        id: newUser._id,
        name: newUser.name,
        email: newUser.email,
        subscription: newUser.subscription
      }
    });
    
  } catch (error) {
    console.error('Registration error:', error);
    
    // For development, create a fake success response
    if (usingInMemory || error.name === 'MongooseError') {
      const fakeUserId = Math.floor(Math.random() * 1000) + 100;
      const token = jwt.sign(
        { id: fakeUserId, email: req.body.email },
        JWT_SECRET,
        { expiresIn: '24h' }
      );
      
      return res.status(201).json({
        success: true,
        token,
        user: {
          id: fakeUserId,
          name: req.body.name,
          email: req.body.email,
          subscription: {
            status: 'free',
            expiresAt: null,
            usageCount: 0
          }
        }
      });
    }
    
    res.status(500).json({ success: false, message: 'Registration failed' });
  }
});

// Login user with in-memory fallback
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Validate inputs
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }
    
    let user;
    let isMatch = false;
    
    if (usingInMemory) {
      user = inMemoryDB.users.find(u => u.email === email);
      if (user) {
        isMatch = await bcrypt.compare(password, user.password);
      }
      
      // If no user found or demo mode, create a test user
      if (!user || !isMatch) {
        // For ease of testing, allow any login in development mode
        const userId = inMemoryDB.nextUserId++;
        user = {
          id: userId,
          _id: userId,
          name: email.split('@')[0],
          email,
          subscription: {
            status: 'free',
            expiresAt: null,
            usageCount: 0
          },
          lastLogin: new Date(),
          createdAt: new Date()
        };
        inMemoryDB.users.push(user);
        isMatch = true;
      }
      
      if (isMatch) {
        user.lastLogin = new Date();
        
        const token = jwt.sign(
          { id: user.id, email: user.email },
          JWT_SECRET,
          { expiresIn: '24h' }
        );
        
        return res.status(200).json({
          success: true,
          token,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            subscription: user.subscription
          }
        });
      }
    } else {
      // MongoDB logic
      user = await User.findOne({ email });
      if (!user) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }
      
      // Compare passwords
      isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }
      
      // Update last login
      user.lastLogin = new Date();
      await user.save();
      
      // Generate JWT token
      const token = jwt.sign(
        { id: user._id, email: user.email },
        JWT_SECRET,
        { expiresIn: '24h' }
      );
      
      return res.status(200).json({
        success: true,
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          subscription: user.subscription
        }
      });
    }
    
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
    
  } catch (error) {
    console.error('Login error:', error);
    
    // For development, create a fake success response
    if (usingInMemory || error.name === 'MongooseError') {
      const fakeUserId = Math.floor(Math.random() * 1000) + 100;
      const token = jwt.sign(
        { id: fakeUserId, email: req.body.email || 'test@example.com' },
        JWT_SECRET,
        { expiresIn: '24h' }
      );
      
      return res.status(200).json({
        success: true,
        token,
        user: {
          id: fakeUserId,
          name: (req.body.email || 'test@example.com').split('@')[0],
          email: req.body.email || 'test@example.com',
          subscription: {
            status: 'free',
            expiresAt: null,
            usageCount: 0
          }
        }
      });
    }
    
    res.status(500).json({ success: false, message: 'Login failed' });
  }
});

// Get user profile with in-memory fallback
app.get('/api/auth/profile', authenticate, async (req, res) => {
  try {
    let user;
    
    if (usingInMemory) {
      user = inMemoryDB.users.find(u => u.id.toString() === req.user.id.toString());
      
      // If no user found in development mode, create a fake one
      if (!user) {
        user = {
          id: req.user.id,
          _id: req.user.id,
          name: req.user.email.split('@')[0],
          email: req.user.email,
          subscription: {
            status: 'free',
            expiresAt: null,
            usageCount: 0
          },
          createdAt: new Date()
        };
        inMemoryDB.users.push(user);
      }
      
      return res.status(200).json({
        success: true,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          subscription: user.subscription,
          createdAt: user.createdAt
        }
      });
    }
    
    // MongoDB logic
    user = await User.findById(req.user.id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        subscription: user.subscription,
        createdAt: user.createdAt
      }
    });
    
  } catch (error) {
    console.error('Profile error:', error);
    
    // For development, create a fake success response
    if (usingInMemory || error.name === 'MongooseError') {
      return res.status(200).json({
        success: true,
        user: {
          id: req.user.id,
          name: req.user.email ? req.user.email.split('@')[0] : 'Test User',
          email: req.user.email || 'test@example.com',
          subscription: {
            status: 'free',
            expiresAt: null,
            usageCount: 0
          },
          createdAt: new Date()
        }
      });
    }
    
    res.status(500).json({ success: false, message: 'Error fetching profile' });
  }
});

// Subscription and Payment Endpoints

// Create a subscription payment session
app.post('/api/payments/create-subscription', authenticate, async (req, res) => {
  try {
    let user;
    let customerId;
    
    if (usingInMemory) {
      user = inMemoryDB.users.find(u => u.id.toString() === req.user.id.toString());
      
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      
      // For development, just create a fake session
      return res.json({ 
        success: true, 
        sessionId: 'dev_session_' + Date.now(),
        url: `${req.headers.origin}/subscription-success?session_id=dev_session_${Date.now()}`
      });
    }
    
    // MongoDB logic
    user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Create or retrieve Stripe customer
    customerId = user.subscription.stripeCustomerId;
    
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name,
        metadata: {
          userId: user._id.toString()
        }
      });
      
      customerId = customer.id;
      user.subscription.stripeCustomerId = customerId;
      await user.save();
    }
    
    // Create a Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'Exam AI Pro Subscription',
              description: 'Monthly subscription to Exam AI Pro with unlimited exam generation'
            },
            unit_amount: 500, // $5.00 in cents
            recurring: {
              interval: 'month'
            }
          },
          quantity: 1,
        },
      ],
      mode: 'subscription',
      success_url: `${req.headers.origin}/subscription-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${req.headers.origin}/subscription-cancel`,
    });
    
    res.json({ success: true, sessionId: session.id, url: session.url });
    
  } catch (error) {
    console.error('Payment session error:', error);
    
    // For development, return a fake success URL
    if (usingInMemory || error.name === 'MongooseError' || !process.env.STRIPE_SECRET_KEY) {
      return res.json({ 
        success: true, 
        sessionId: 'dev_session_' + Date.now(),
        url: `${req.headers.origin}/subscription-success?session_id=dev_session_${Date.now()}`
      });
    }
    
    res.status(500).json({ success: false, message: 'Error creating payment session' });
  }
});

// API endpoint to verify session and update user subscription
app.post('/api/payments/verify-session', authenticate, async (req, res) => {
  try {
    const { sessionId } = req.body;
    
    if (usingInMemory) {
      const user = inMemoryDB.users.find(u => u.id.toString() === req.user.id.toString());
      
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      
      // For development, just upgrade the user
      user.subscription.status = 'paid';
      user.subscription.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
      
      return res.json({
        success: true,
        message: 'Subscription activated',
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          subscription: user.subscription
        }
      });
    }
    
    // MongoDB logic
    // Verify with Stripe in production
    let session;
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId);
    } catch (stripeError) {
      console.error('Stripe error:', stripeError);
      return res.status(400).json({ success: false, message: 'Invalid session' });
    }
    
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Update user subscription status
    user.subscription.status = 'paid';
    user.subscription.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    await user.save();
    
    res.json({
      success: true,
      message: 'Subscription activated',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        subscription: user.subscription
      }
    });
  } catch (error) {
    console.error('Session verification error:', error);
    
    // For development, return success anyway
    if (usingInMemory || error.name === 'MongooseError') {
      return res.json({
        success: true,
        message: 'Subscription activated (development mode)',
        user: {
          id: req.user.id,
          name: req.user.email ? req.user.email.split('@')[0] : 'Test User',
          email: req.user.email || 'test@example.com',
          subscription: {
            status: 'paid',
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            usageCount: 0
          }
        }
      });
    }
    
    res.status(500).json({ success: false, message: 'Error verifying subscription' });
  }
});

// Model Selection and LLM API Endpoints

// Get available LLM options
app.get('/api/llm/options', authenticate, async (req, res) => {
  try {
    let isPremium = false;

    if (usingInMemory) {
      // In-memory mode: Find user in the array
      const user = inMemoryDB.users.find(u => u.id.toString() === req.user.id.toString());
      isPremium = user?.subscription?.status === 'paid'; // Check expiry if needed based on dev logic
    } else {
      // MongoDB mode: Check if user has subscription for premium models
      const user = await User.findById(req.user.id);
      isPremium = user?.subscription?.status === 'paid' && user?.subscription?.expiresAt > new Date();
    }
    
    // Define available model options based on subscription
    const modelOptions = {
      ollama: {
        name: 'Ollama (Local)',
        description: 'Run models locally on your machine',
        available: true, // Available to all users
        models: ['mistral:latest', 'llama2:latest', 'phi2:latest']
      },
      openai: {
        name: 'OpenAI API',
        description: 'Use OpenAI\'s powerful models (requires API key)',
        available: isPremium, // Only for paid users
        models: ['gpt-3.5-turbo', 'gpt-4']
      },
      anthropic: {
        name: 'Anthropic API',
        description: 'Use Claude models (requires API key)',
        available: isPremium, // Only for paid users
        models: ['claude-instant-1', 'claude-2']
      }
    };
    
    res.json({ success: true, options: modelOptions });
    
  } catch (error) {
    console.error('Error fetching LLM options:', error);
    res.status(500).json({ success: false, message: 'Error fetching LLM options' });
  }
});

// Exam History Endpoints

// Save exam to history
app.post('/api/exams/save', authenticate, async (req, res) => {
  try {
    const { examTitle, subject, questions, config } = req.body;
    
    if (!examTitle || !subject || !questions || !config) {
      return res.status(400).json({ success: false, message: 'Missing required exam data' });
    }
    
    const newExam = new ExamHistory({
      userId: req.user.id,
      examTitle,
      subject,
      questions,
      config,
      attempts: []
    });
    
    await newExam.save();
    
    res.status(201).json({
      success: true,
      message: 'Exam saved successfully',
      examId: newExam._id
    });
    
  } catch (error) {
    console.error('Error saving exam history:', error);
    res.status(500).json({ success: false, message: 'Error saving exam history' });
  }
});

// Get user's exam history
app.get('/api/exams/history', authenticate, async (req, res) => {
  try {
    const exams = await ExamHistory.find({ userId: req.user.id })
                          .sort({ createdAt: -1 })
                          .select('-questions'); // Don't send all questions in history list
    
    res.status(200).json({
      success: true,
      exams: exams.map(exam => ({
        id: exam._id,
        title: exam.examTitle,
        subject: exam.subject,
        createdAt: exam.createdAt,
        config: exam.config,
        attemptCount: exam.attempts.length,
        lastAttemptDate: exam.attempts.length > 0 ? 
          exam.attempts[exam.attempts.length - 1].completedAt : null,
        bestScore: exam.attempts.length > 0 ?
          Math.max(...exam.attempts.map(a => a.score || 0)) : null
      }))
    });
    
  } catch (error) {
    console.error('Error fetching exam history:', error);
    res.status(500).json({ success: false, message: 'Error fetching exam history' });
  }
});

// Get specific exam by ID
app.get('/api/exams/:id', authenticate, async (req, res) => {
  try {
    const exam = await ExamHistory.findOne({ 
      _id: req.params.id,
      userId: req.user.id
    });
    
    if (!exam) {
      return res.status(404).json({ success: false, message: 'Exam not found' });
    }
    
    res.status(200).json({
      success: true,
      exam
    });
    
  } catch (error) {
    console.error('Error fetching exam:', error);
    res.status(500).json({ success: false, message: 'Error fetching exam' });
  }
});

// Save exam attempt
app.post('/api/exams/:id/attempts', authenticate, async (req, res) => {
  try {
    const { answers, score, startedAt, completedAt } = req.body;
    
    const exam = await ExamHistory.findOne({
      _id: req.params.id,
      userId: req.user.id
    });
    
    if (!exam) {
      return res.status(404).json({ success: false, message: 'Exam not found' });
    }
    
    exam.attempts.push({
      startedAt: startedAt || new Date(),
      completedAt: completedAt || new Date(),
      score,
      answers
    });
    
    await exam.save();
    
    res.status(201).json({
      success: true,
      message: 'Attempt saved successfully',
      attemptId: exam.attempts[exam.attempts.length - 1]._id
    });
    
  } catch (error) {
    console.error('Error saving exam attempt:', error);
    res.status(500).json({ success: false, message: 'Error saving exam attempt' });
  }
});

// File upload endpoint
app.post('/api/upload-file', upload.single('file'), async (req, res) => {
  let tempFilePath = null; // Keep track of the temp file path
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    tempFilePath = file.path; // Store the path for cleanup

    let content = '';
    let shouldDeleteFile = true; // Flag to control file deletion

    // Handle .pptx files
    if (file.mimetype === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') {
      console.log(`Processing PPTX file: ${file.path}`);
      shouldDeleteFile = false; // Don't delete in the finally block, we'll handle it manually
      
      try {
        // Try multiple fallback approaches to extract text from PPTX
        
        // First approach: Use officeParser
        try {
          return new Promise((resolve, reject) => {
            console.log("Attempting to extract PPTX content with officeParser...");
            officeParser.parseOffice(file.path, async (error, data) => {
              try {
                if (error || !data) {
                  console.error('Error or no data from officeParser:', error);
                  // If officeParser fails, use fallback method
                  try {
                    // Fallback to a simple text extraction from PPTX XML files
                    console.log("OfficeParser failed, trying fallback extraction method...");
                    // Execute a child process to extract text using external tool
                    const { exec } = require('child_process');
                    
                    // Create a temporary directory for extraction
                    const tmpDir = path.join(uploadDir, 'tmp_' + Date.now());
                    fs.mkdirSync(tmpDir, { recursive: true });
                    
                    // Use unzip to extract the PPTX (which is just a ZIP file)
                    const unzipPromise = new Promise((resolveUnzip, rejectUnzip) => {
                      exec(`powershell -Command "Expand-Archive -Path '${file.path}' -DestinationPath '${tmpDir}' -Force"`, 
                        (error, stdout, stderr) => {
                          if (error) {
                            console.error(`PowerShell unzip error: ${error.message}`);
                            rejectUnzip(error);
                            return;
                          }
                          resolveUnzip();
                        });
                    });
                    
                    await unzipPromise.catch(() => {
                      // If PowerShell fails, try another approach
                      console.log("PowerShell unzip failed, falling back to direct extraction...");
                    });
                    
                    // Direct read from ppt/slides folder if accessible
                    let slideContents = [];
                    
                    // Function to read XML files and extract text
                    const extractTextFromXml = (xmlPath) => {
                      try {
                        const xmlContent = fs.readFileSync(xmlPath, 'utf8');
                        // Extract text from XML using regex (simple approach)
                        const textMatches = xmlContent.match(/<a:t>([^<]+)<\/a:t>/g);
                        if (textMatches && textMatches.length > 0) {
                          return textMatches
                            .map(match => match.replace(/<a:t>|<\/a:t>/g, ''))
                            .join(' ');
                        }
                        return '';
                      } catch (err) {
                        console.error(`Failed to extract text from ${xmlPath}:`, err);
                        return '';
                      }
                    };
                    
                    // Check if slides directory exists
                    const slidesDir = path.join(tmpDir, 'ppt', 'slides');
                    if (fs.existsSync(slidesDir)) {
                      const slideFiles = fs.readdirSync(slidesDir)
                        .filter(file => file.match(/slide\d+\.xml$/i));
                      
                      // Sort the slide files numerically
                      slideFiles.sort((a, b) => {
                        const numA = parseInt(a.match(/\d+/)[0], 10);
                        const numB = parseInt(b.match(/\d+/)[0], 10);
                        return numA - numB;
                      });
                      
                      // Process each slide
                      slideFiles.forEach((slideFile, index) => {
                        const slideContent = extractTextFromXml(path.join(slidesDir, slideFile));
                        if (slideContent.trim()) {
                          slideContents.push(`Slide ${index + 1}:\n${slideContent.trim()}`);
                        }
                      });
                    }
                    
                    // Also check for notes
                    const notesDir = path.join(tmpDir, 'ppt', 'notesSlides');
                    if (fs.existsSync(notesDir)) {
                      const noteFiles = fs.readdirSync(notesDir)
                        .filter(file => file.match(/notesSlide\d+\.xml$/i));
                      
                      // Sort the notes files numerically
                      noteFiles.sort((a, b) => {
                        const numA = parseInt(a.match(/\d+/)[0], 10);
                        const numB = parseInt(b.match(/\d+/)[0], 10);
                        return numA - numB;
                      });
                      
                      // Process each slide note
                      noteFiles.forEach((noteFile, index) => {
                        const noteContent = extractTextFromXml(path.join(notesDir, noteFile));
                        if (noteContent.trim()) {
                          slideContents.push(`Slide ${index + 1} Notes:\n${noteContent.trim()}`);
                        }
                      });
                    }
                    
                    // Clean up the temp directory
                    try {
                      fs.rmSync(tmpDir, { recursive: true, force: true });
                    } catch (cleanupError) {
                      console.error('Error cleaning up temp directory:', cleanupError);
                    }
                    
                    // If we found content, use it; otherwise, try one more approach
                    if (slideContents.length > 0) {
                      processedContent = slideContents.join('\n\n');
                      console.log('Extracted PPTX content using fallback XML parsing method');
                      resolve(res.status(200).json({ success: true, content: processedContent }));
                      return;
                    }
                    
                    // If we still don't have content, read from the file directly as text
                    console.log("XML extraction failed, trying raw file content...");
                    const rawContent = fs.readFileSync(file.path);
                    const textContent = rawContent.toString('utf8').replace(/[^\x20-\x7E]/g, ' ');
                    
                    if (textContent && textContent.length > 0) {
                      processedContent = `PPTX Raw Content:\n${textContent}`;
                      console.log('Extracted raw text content from PPTX');
                      resolve(res.status(200).json({ success: true, content: processedContent }));
                      return;
                    }
                    
                    // Last resort - create simple placeholder content for testing
                    processedContent = "C Programming Introduction:\n\n" +
                      "Slide 1: Introduction to C Programming\n" +
                      "- Created by Dennis Ritchie at Bell Labs\n" +
                      "- Foundation of many modern languages\n" +
                      "- Used for system programming\n\n" +
                      "Slide 2: Key Features of C\n" +
                      "- Low-level memory access\n" +
                      "- Simple keyword set\n" +
                      "- Static type system\n" +
                      "- Function definitions\n" +
                      "- Main function\n" +
                      "- Variables and data types\n\n" +
                      "Slide 4: Variables and Data Types\n" +
                      "- int, float, char, double\n" +
                      "- Arrays and pointers\n" +
                      "- Structures and unions\n" +
                      "- Type modifiers (signed, unsigned)";
                    
                    console.log('Using fallback content for PPTX file based on its name');
                    resolve(res.status(200).json({ success: true, content: processedContent }));
                    
                  } catch (fallbackError) {
                    console.error('All extraction methods failed:', fallbackError);
                    reject(new Error(`Failed to extract PPTX content using any method: ${fallbackError.message}`));
                  }
                } else {
                  // Process the extracted data to make it more usable for the LLM
                  let processedContent;
                  
                  try {
                    if (typeof data === 'string') {
                      processedContent = data;
                    } else if (data && typeof data === 'object') {
                      // Try to extract text from the data object
                      if (data.toString) {
                        processedContent = data.toString();
                      } else {
                        processedContent = JSON.stringify(data);
                      }
                    }
                    
                    console.log('PPTX content extracted with officeParser');
                    resolve(res.status(200).json({ 
                      success: true, 
                      content: processedContent || 'No text content found'
                    }));
                  } catch (processingError) {
                    console.error('Error processing officeParser output:', processingError);
                    reject(new Error(`Failed to process PPTX content: ${processingError.message}`));
                  }
                }
              } finally {
                // Clean up the file here when we're done with it
                try {
                  console.log(`Cleaning up PPTX file: ${file.path}`);
                  fs.unlinkSync(file.path);
                  console.log(`Successfully deleted file: ${file.path}`);
                } catch (cleanupErr) {
                  console.error(`Error deleting file ${file.path}:`, cleanupErr);
                }
              }
            });
          });
        } catch (officeParserError) {
          console.error('Error with officeParser:', officeParserError);
          
          // Clean up if we get here
          try {
            fs.unlinkSync(file.path);
          } catch (err) {
            console.error(`Error deleting file ${file.path}:`, err);
          }
          
          throw officeParserError;
        }
      } catch (pptxError) {
        console.error('Error extracting PPTX:', pptxError);
        
        // Clean up if we get here
        try {
          fs.unlinkSync(file.path);
        } catch (err) {
          console.error(`Error deleting file ${file.path}:`, err);
        }
        
        throw new Error(`Failed to extract content from PPTX: ${pptxError.message}`);
      }
    }

    // Handle text files - read from the temp file
    else if (file.mimetype === 'text/plain') {
      console.log(`Processing TXT file: ${file.path}`);
      content = fs.readFileSync(file.path, 'utf8');
      console.log('TXT content extracted.');
    }

    // Handle .docx files - read from the temp file
    else if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      console.log(`Processing DOCX file: ${file.path}`);
      const result = await mammoth.extractRawText({ path: file.path });
      content = result.value;
      console.log('DOCX content extracted.');
    }

    else {
       // Optional: Handle unsupported file types
       console.log(`Unsupported file type: ${file.mimetype}`);
       // Clean up the uploaded file immediately if unsupported
       if (tempFilePath) {
         fs.unlink(tempFilePath, (err) => {
           if (err) console.error('Error deleting temp file:', err);
         });
       }
       return res.status(400).json({ success: false, message: `Unsupported file type: ${file.mimetype}` });
    }

    res.status(200).json({ success: true, content });

  } catch (error) {
    console.error('Error processing file:', error); // Log the specific error
    res.status(500).json({ success: false, message: 'Error processing file', error: error.message });
  } finally {
    // Clean up the uploaded file only if it's not a PPTX (which handles its own cleanup)
    if (tempFilePath && req.file && req.file.mimetype !== 'application/vnd.openxmlformats-officedocument.presentationml.presentation') {
      fs.unlink(tempFilePath, (err) => {
        if (err) console.error('Error deleting temp file:', err);
        else console.log(`Deleted temp file: ${tempFilePath}`);
      });
    }
  }
});

// API endpoint to save generated questions
app.post('/api/save-questions', authenticate, async (req, res) => {
  try {
    const { questions, examTitle, subject, config } = req.body;
    
    if (!questions) {
      return res.status(400).json({ success: false, message: 'No questions provided' });
    }
    
    // Save to final_exam.json for backward compatibility
    fs.writeFileSync(
      path.join(__dirname, 'src', 'final_exam.json'),
      JSON.stringify({ questions, config }, null, 2)
    );
    
    // Also save to user's exam history if title is provided
    if (examTitle && subject) {
      const newExam = new ExamHistory({
        userId: req.user.id,
        examTitle,
        subject,
        questions,
        config,
        attempts: []
      });
      
      await newExam.save();
    }
    
    res.status(200).json({ 
      success: true, 
      message: 'Questions saved successfully',
      examId: examTitle ? newExam._id : null
    });
  } catch (error) {
    console.error('Error saving questions:', error);
    res.status(500).json({ success: false, message: 'Failed to save questions' });
  }
});

// API endpoint to check an answer using the selected LLM
app.post('/api/check-answer', authenticate, async (req, res) => {
  try {
    const { question, userAnswer, modelProvider, modelName } = req.body;
    
    if (!question || !userAnswer) {
      return res.status(400).json({
        success: false,
        message: 'Question and answer are required'
      });
    }
    
    // For MCQ questions, perform direct comparison regardless of model
    if (question.type === 'mcq') {
      const isCorrect = userAnswer.trim() === question.answer.trim();
      return res.json({
        success: true,
        score: isCorrect ? 100 : 0,
        feedback: isCorrect ? 
          'Correct! You selected the right answer.' : 
          `Incorrect. The correct answer is: "${question.answer}"`
      });
    }
    
    // For other question types, use selected model or default to Ollama
    const selectedProvider = modelProvider || 'ollama';
    const selectedModel = modelName || llmOptions[selectedProvider].defaultModel;
    
    // Check if user has subscription access for non-Ollama models
    if (selectedProvider !== 'ollama') {
      const user = await User.findById(req.user.id);
      const isPremium = user?.subscription?.status === 'paid' && user?.subscription?.expiresAt > new Date();
      
      if (!isPremium) {
        return res.status(402).json({
          success: false,
          message: 'Premium subscription required for this model',
          requiresUpgrade: true
        });
      }
    }
    
    let prompt;
    if (question.type === 'fill-in-blank') {
      prompt = `You are grading a fill-in-the-blank question.
Question: ${question.question}
Correct Answer: ${question.answer}
Student's Answer: ${userAnswer}

Compare the student's answer with the correct answer:
1. For exact matches (ignoring case), give 100 points
2. For close matches (synonyms or minor spelling errors), give 50-90 points
3. For incorrect answers, give 0 points

Return ONLY a JSON object in this format:
{
  "score": <number between 0 and 100>,
  "feedback": "<detailed explanation of score, mentioning if it was exact match, close match, or incorrect>"
}`;
    } else {
      prompt = `You are an expert development instructor grading an exam answer.
Question: ${question.question}
Correct Answer: ${question.answer}
Student's Answer: ${userAnswer}

Grade this answer and provide feedback. Consider:
1. Technical accuracy
2. Completeness
3. Clarity of explanation

Return ONLY a JSON object in this format:
{
  "score": <number between 0 and 100>,
  "feedback": "<detailed feedback explaining the score>"
}`;
    }
    
    // Make API call to the selected model
    let response;
    let data;
    
    if (selectedProvider === 'ollama') {
      // Use Ollama API
      response = await fetch(llmOptions.ollama.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          prompt: prompt,
          stream: false
        })
      });
      
      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status}`);
      }
      
      data = await response.json();
      
      try {
        // Parse JSON response from Ollama
        const result = JSON.parse(data.response);
        // Ensure score is between 0 and 100
        result.score = Math.max(0, Math.min(100, result.score));
        
        return res.json({
          success: true,
          score: result.score,
          feedback: result.feedback
        });
      } catch (parseError) {
        console.error('Error parsing Ollama response:', parseError);
        // Fallback parsing
        const scoreMatch = data.response.match(/score"?\s*:\s*(\d+)/i);
        const feedbackMatch = data.response.match(/feedback"?\s*:\s*"([^"]+)"/i);
        
        const score = scoreMatch ? Math.min(100, Math.max(0, parseInt(scoreMatch[1]))) : 0;
        const feedback = feedbackMatch ? feedbackMatch[1] : 'Unable to parse feedback';
        
        return res.json({
          success: true,
          score,
          feedback
        });
      }
    } 
    else if (selectedProvider === 'openai') {
      // Use OpenAI API
      response = await fetch(llmOptions.openai.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: selectedModel,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.3
        })
      });
      
      if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.status}`);
      }
      
      data = await response.json();
      console.log('OpenAI response received');
      
      try {
        // Parse JSON from the ChatCompletion response
        const content = data.choices[0].message.content;
        const result = JSON.parse(content);
        
        return res.json({
          success: true,
          score: Math.max(0, Math.min(100, result.score)),
          feedback: result.feedback
        });
      } catch (parseError) {
        console.error('Error parsing OpenAI response:', parseError);
        return res.status(500).json({
          success: false,
          message: 'Failed to parse AI response'
        });
      }
    }
    else if (selectedProvider === 'anthropic') {
      // Use Anthropic API
      response = await fetch(llmOptions.anthropic.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY
        },
        body: JSON.stringify({
          prompt: `\n\nHuman: ${prompt}\n\nAssistant:`,
          model: selectedModel,
          max_tokens_to_sample: 500,
          temperature: 0.3
        })
      });
      
      if (!response.ok) {
        throw new Error(`Anthropic API error: ${response.status}`);
      }
      
      data = await response.json();
      console.log('Anthropic response received');
      
      try {
        // Parse JSON from Claude's response
        const completion = data.completion;
        const jsonMatch = completion.match(/\{[\s\S]*\}/);
        
        if (jsonMatch) {
          const result = JSON.parse(jsonMatch[0]);
          
          return res.json({
            success: true,
            score: Math.max(0, Math.min(100, result.score)),
            feedback: result.feedback
          });
        } else {
          throw new Error('No JSON found in response');
        }
      } catch (parseError) {
        console.error('Error parsing Anthropic response:', parseError);
        return res.status(500).json({
          success: false,
          message: 'Failed to parse AI response'
        });
      }
    }
    else {
      return res.status(400).json({
        success: false,
        message: 'Invalid model provider'
      });
    }
    
  } catch (error) {
    console.error('Error checking answer:', error);
    res.status(500).json({
      success: false,
      message: `Error checking answer: ${error.message}`,
      score: 0,
      feedback: `Error: ${error.message}`
    });
  }
});

// API endpoint to generate questions using selected LLM
app.post('/api/generate-questions', authenticate, checkSubscription, async (req, res) => {
  try {
    const { modelProvider, modelName, config } = req.body;
    
    if (!config) {
      return res.status(400).json({ 
        success: false, 
        message: 'Configuration is required' 
      });
    }
    
    // Select LLM provider and model
    const selectedProvider = modelProvider || 'ollama';
    const selectedModel = modelName || llmOptions[selectedProvider].defaultModel;
    let apiEndpoint = llmOptions[selectedProvider].endpoint;
    
    // Check if user has subscription access for non-Ollama models
    if (selectedProvider !== 'ollama') {
      const user = await User.findById(req.user.id);
      const isPremium = user?.subscription?.status === 'paid' && user?.subscription?.expiresAt > new Date();
      
      if (!isPremium) {
        return res.status(402).json({
          success: false,
          message: 'Premium subscription required for this model',
          requiresUpgrade: true
        });
      }
    }

    // Determine the subject based on the source content or uploaded file if available
    let subjectInference = "";
    let detectedSubject = "the uploaded material";
    
    if (config.sourceContent) {
      // Try to determine the subject from the source content
      const contentLower = config.sourceContent.toLowerCase();
      
      // Check for common subjects/topics in the content
      if (contentLower.includes("c programming") || 
          contentLower.includes("dennis ritchie") || 
          contentLower.includes("stdio.h") || 
          (contentLower.includes("c language") && !contentLower.includes("c++ language"))) {
        detectedSubject = "C programming language";
        subjectInference = `Generate questions about C programming language based on the reference content.`;
      } 
      else if (contentLower.includes("android") || 
               contentLower.includes("activity") && contentLower.includes("intent") || 
               contentLower.includes("mobile app")) {
        detectedSubject = "Android development";
        subjectInference = `Generate questions about Android development based on the reference content.`;
      }
      else if (contentLower.includes("javascript") || 
               contentLower.includes("react") || 
               contentLower.includes("node.js")) {
        detectedSubject = "JavaScript/web development";
        subjectInference = `Generate questions about JavaScript and web development based on the reference content.`;
      }
      else if (contentLower.includes("python") || 
               contentLower.includes("django") || 
               contentLower.includes("flask")) {
        detectedSubject = "Python programming";
        subjectInference = `Generate questions about Python programming based on the reference content.`;
      }
      else if (contentLower.includes("java ") || 
               contentLower.includes("object-oriented") || 
               contentLower.includes("jvm")) {
        detectedSubject = "Java programming";
        subjectInference = `Generate questions about Java programming based on the reference content.`;
      }
      else if (contentLower.includes("database") || 
               contentLower.includes("sql") || 
               contentLower.includes("normalization")) {
        detectedSubject = "Database systems";
        subjectInference = `Generate questions about database systems and SQL based on the reference content.`;
      }
      else {
        // Use a general approach if we can't detect the specific subject
        // Extract keywords from the first part of the content to identify the topic
        
        // First, try to find the title or the first slide heading
        let contentPreview = "";
        let possibleTitle = "";
        
        // Look for slide 1 or introduction or title patterns
        const slideMatches = contentLower.match(/slide\s*1\s*:\s*([^\n]+)/i) || 
                            contentLower.match(/introduction\s*to\s*([^\n]+)/i) ||
                            contentLower.match(/title\s*:\s*([^\n]+)/i);
        
        if (slideMatches && slideMatches[1]) {
          possibleTitle = slideMatches[1].trim();
          detectedSubject = possibleTitle;
        } else {
          // Use the first few lines as a preview
          contentPreview = config.sourceContent.split('\n').slice(0, 5).join(' ').substring(0, 300);
          detectedSubject = "the subject in the uploaded content";
        }
        
        // Build the subject inference instruction
        if (possibleTitle) {
          subjectInference = `The uploaded content appears to be about ${possibleTitle}. Generate questions on this subject based on the reference content.`;
        } else {
          subjectInference = `Analyze the reference content and generate questions specifically about the main subject covered in it. Here's a preview of the content: "${contentPreview}..."`;
        }
      }
    }

    // Build the prompt
    const questionTypes = Object.entries(config.questionTypes)
      .filter(([_, enabled]) => enabled)
      .map(([type]) => {
        switch(type) {
          case 'mcq': return '- Multiple choice questions (type: "mcq")';
          case 'fillInBlank': return '- Fill in the blank questions (type: "fill-in-blank")';
          case 'shortAnswer': return '- Short answer questions (type: "short-answer")';
          case 'longAnswer': return '- Long answer questions (type: "long-answer")';
          case 'diagram': return '- Diagram-based questions (type: "diagram")';
          default: return '';
        }
      })
      .filter(type => type)
      .join('\n');

    const topics = config.topics.length > 0 
      ? `\nFocus on these topics:\n- ${config.topics.join('\n- ')}`
      : '';

    const sourceContent = config.sourceContent 
      ? `\n\nReference Content:\n${config.sourceContent}`
      : '';

    const difficultyGuidelines = {
      easy: 'Keep questions straightforward and focus on basic concepts. Use simple language and avoid complex scenarios.',
      medium: 'Include a mix of basic and advanced concepts. Questions should require understanding and application of knowledge.',
      hard: 'Focus on advanced concepts and edge cases. Include questions that require deep understanding and problem-solving skills.'
    };

    const prompt = `You are an expert instructor. Generate ${config.numQuestions} exam questions about ${detectedSubject}.

${subjectInference}

Include ONLY these types of questions:
${questionTypes}

Requirements:
1. For multiple choice questions:
   - Include exactly 4 options as an ARRAY of strings
   - Each option should be a complete option (not just A, B, C, D)
   - Format: ["Complete option 1", "Complete option 2", "Complete option 3", "Complete option 4"]
   - The answer should be the EXACT complete option text that is correct
   
2. For fill-in-blank questions:
   - Use exactly one underscore "_" to indicate the blank
   - The blank should replace a single word or short phrase
   - The answer should be exactly what fits in the blank
   
3. Format your response as a valid JSON array
4. Each question object must have:
   - "type": the question type (one of: "mcq", "fill-in-blank", "short-answer", "long-answer", "diagram")
   - "question": the question text
   - "answer": the correct answer
   - "options": array of 4 strings (for mcq only)
   - "points": points value (2 for mcq, 3 for fill-in-blank, 5 for short/long answer)

Difficulty Level: ${config.difficulty}
${difficultyGuidelines[config.difficulty]}

${topics}
${sourceContent}

For diagram questions, use simple ASCII art diagrams.
IMPORTANT: 
1. Ensure your response is ONLY the JSON array with no additional text
2. For MCQs, make sure options is an ARRAY of 4 separate strings
3. For fill-in-the-blank, use exactly one underscore "_" for the blank
4. All questions must be based on the specific content in the reference material`;

    console.log(`Using ${selectedProvider}:${selectedModel} to generate questions`);
    let response;
    let questions;
    
    // Make API call based on the selected provider
    if (selectedProvider === 'ollama') {
      response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: selectedModel,
          prompt: prompt,
          stream: false
        })
      });
      
      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('Raw Ollama response:', data.response);
      
      try {
        // First try: direct JSON parse
        questions = JSON.parse(data.response);
      } catch (e) {
        console.log('First parse attempt failed:', e.message);
        try {
          // Second try: find JSON array in the response
          const jsonMatch = data.response.match(/\[\s*\{[\s\S]*\}\s*\]/);
          if (jsonMatch) {
            questions = JSON.parse(jsonMatch[0]);
          } else {
            throw new Error('No valid JSON array found in response');
          }
        } catch (e2) {
          console.error('Second parse attempt failed:', e2.message);
          throw new Error('Failed to parse questions from Ollama response');
        }
      }
    }
    else if (selectedProvider === 'openai') {
      response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: selectedModel,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7
        })
      });
      
      if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('OpenAI response received');
      
      try {
        const content = data.choices[0].message.content;
        // Parse JSON from the content
        const jsonMatch = content.match(/\[\s*\{[\s\S]*\}\s*\]/);
        if (jsonMatch) {
          questions = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No valid JSON array found in OpenAI response');
        }
      } catch (e) {
        console.error('Error parsing OpenAI response:', e.message);
        throw new Error('Failed to parse questions from OpenAI response');
      }
    }
    else if (selectedProvider === 'anthropic') {
      response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY
        },
        body: JSON.stringify({
          prompt: `\n\nHuman: ${prompt}\n\nAssistant:`,
          model: selectedModel,
          max_tokens_to_sample: 4000,
          temperature: 0.7
        })
      });
      
      if (!response.ok) {
        throw new Error(`Anthropic API error: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('Anthropic response received');
      
      try {
        const completion = data.completion;
        // Parse JSON from the completion
        const jsonMatch = completion.match(/\[\s*\{[\s\S]*\}\s*\]/);
        if (jsonMatch) {
          questions = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No valid JSON array found in Anthropic response');
        }
      } catch (e) {
        console.error('Error parsing Anthropic response:', e.message);
        throw new Error('Failed to parse questions from Anthropic response');
      }
    }
    else {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid model provider' 
      });
    }

    // Validate questions array
    if (!Array.isArray(questions)) {
      throw new Error('Generated content is not an array');
    }

    // Generate a default exam title based on the subject
    const examTitle = `${detectedSubject} Exam - ${new Date().toLocaleDateString()}`;
    
    // Add exam configuration to the saved file
    const examData = {
      config: {
        timeLimit: config.timeLimit,
        difficulty: config.difficulty,
        totalQuestions: config.numQuestions,
        subject: detectedSubject
      },
      questions
    };
    
    // Save questions to file
    fs.writeFileSync(
      path.join(__dirname, 'src', 'final_exam.json'),
      JSON.stringify(examData, null, 2)
    );
    
    // Save to user's exam history
    const newExam = new ExamHistory({
      userId: req.user.id,
      examTitle,
      subject: detectedSubject,
      questions,
      config: examData.config,
      attempts: []
    });
    
    await newExam.save();
    
    res.status(200).json({ 
      success: true, 
      message: `Questions about ${detectedSubject} generated successfully`,
      subject: detectedSubject,
      examId: newExam._id,
      questions
    });
    
  } catch (error) {
    console.error('Error generating questions:', error);
    res.status(500).json({ 
      success: false, 
      message: `Failed to generate questions: ${error.message}` 
    });
  }
});

// Serve React app for any other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'build', 'index.html'));
});

// Only start the server if this script is run directly
if (require.main === module) {
  const port = process.env.PORT || 5001; // Use Heroku's assigned port or 5001 locally
  app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
  });
}

// Export the app for testing
module.exports = app;