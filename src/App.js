import React, { useState, useEffect, createContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import { 
  AppBar, 
  Toolbar, 
  Typography, 
  Button, 
  Container, 
  Box, 
  CssBaseline,
  ThemeProvider, 
  createTheme,
  IconButton,
  Drawer,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Divider,
  useMediaQuery,
  Menu,
  MenuItem,
  Avatar,
  Badge,
  Snackbar,
  Alert
} from '@mui/material';
import HomeIcon from '@mui/icons-material/Home';
import QuizIcon from '@mui/icons-material/Quiz';
import SettingsIcon from '@mui/icons-material/Settings';
import MenuIcon from '@mui/icons-material/Menu';
import GitHubIcon from '@mui/icons-material/GitHub';
import BoltIcon from '@mui/icons-material/Bolt';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import HistoryIcon from '@mui/icons-material/History';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import LogoutIcon from '@mui/icons-material/Logout';
import LockIcon from '@mui/icons-material/Lock';
import StarIcon from '@mui/icons-material/Star';
import Home from './components/Home';
import Quiz from './components/Quiz';
import Results from './components/Results';
import LLMIntegration from './components/LLMIntegration';
import Login from './components/Auth/Login';
import Register from './components/Auth/Register';
import Profile from './components/Auth/Profile';
import ExamHistory from './components/ExamHistory';
import SubscriptionPlans from './components/Subscription/SubscriptionPlans';
import SubscriptionSuccess from './components/Subscription/SubscriptionSuccess';
import SubscriptionCancel from './components/Subscription/SubscriptionCancel';

// Create a user context that will be available throughout the app
export const UserContext = createContext({
  user: null,
  isAuthenticated: false,
  token: null,
  login: () => {},
  logout: () => {},
  updateUser: () => {}
});

function App() {
  // State for UI elements
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState(null);
  const isMobile = useMediaQuery('(max-width:600px)');

  // State for authentication
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [isAuthenticated, setIsAuthenticated] = useState(!!localStorage.getItem('token'));
  const [authLoading, setAuthLoading] = useState(true);
  
  // State for notifications
  const [notification, setNotification] = useState({
    open: false,
    message: '',
    severity: 'info'
  });

  // Handle authentication on app load
  useEffect(() => {
    const checkAuth = async () => {
      setAuthLoading(true);
      const storedToken = localStorage.getItem('token');
      
      if (storedToken) {
        try {
          // Verify the token by fetching user profile
          const response = await fetch('http://localhost:5001/api/auth/profile', {
            headers: {
              'Authorization': `Bearer ${storedToken}`
            }
          });
          
          if (response.ok) {
            const data = await response.json();
            setUser(data.user);
            setIsAuthenticated(true);
            setToken(storedToken);
          } else {
            // Token is invalid, clear it
            localStorage.removeItem('token');
            setUser(null);
            setIsAuthenticated(false);
            setToken(null);
          }
        } catch (error) {
          console.error('Auth check failed:', error);
          localStorage.removeItem('token');
          setUser(null);
          setIsAuthenticated(false);
          setToken(null);
        }
      }
      
      setAuthLoading(false);
    };
    
    checkAuth();
  }, []);
  
  // Login function
  const login = (userData, authToken) => {
    setUser(userData);
    setToken(authToken);
    setIsAuthenticated(true);
    localStorage.setItem('token', authToken);
    
    // Show success notification
    setNotification({
      open: true,
      message: 'Login successful!',
      severity: 'success'
    });
  };
  
  // Logout function
  const logout = () => {
    setUser(null);
    setToken(null);
    setIsAuthenticated(false);
    localStorage.removeItem('token');
    
    // Show info notification
    setNotification({
      open: true,
      message: 'You have been logged out',
      severity: 'info'
    });
  };
  
  // Update user data function
  const updateUser = (userData) => {
    setUser(userData);
  };
  
  // Handle UI actions
  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };
  
  const handleMenuOpen = (event) => {
    setAnchorEl(event.currentTarget);
  };
  
  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handleCloseNotification = (event, reason) => {
    if (reason === 'clickaway') {
      return;
    }
    setNotification({...notification, open: false});
  };

  // Create a custom theme
  const theme = createTheme({
    palette: {
      primary: {
        main: '#1976d2',
      },
      secondary: {
        main: '#f50057',
      },
    },
    typography: {
      fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
      h3: {
        fontWeight: 600,
      },
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            textTransform: 'none',
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.1)',
          },
        },
      },
    },
  });

  // Navigation items - different for authenticated and non-authenticated users
  const navItems = isAuthenticated ? [
    { name: 'Home', path: '/', icon: <HomeIcon /> },
    { name: 'Exam Creation', path: '/llm', icon: <SettingsIcon /> },
    { name: 'Exam History', path: '/history', icon: <HistoryIcon /> }
  ] : [
    { name: 'Home', path: '/', icon: <HomeIcon /> }
  ];

  // User menu items
  const userMenuItems = isAuthenticated ? [
    { name: 'Profile', path: '/profile', icon: <AccountCircleIcon /> },
    { name: 'Subscription', path: '/subscription', icon: <StarIcon /> },
    { name: 'Logout', action: logout, icon: <LogoutIcon /> }
  ] : [
    { name: 'Login', path: '/login', icon: <LockIcon /> },
    { name: 'Register', path: '/register', icon: <AccountCircleIcon /> }
  ];

  // Create drawer content
  const drawer = (
    <Box sx={{ width: 250 }} onClick={handleDrawerToggle}>
      <Box sx={{ p: 2, display: 'flex', alignItems: 'center' }}>
        <BoltIcon sx={{ mr: 1, color: 'primary.main' }} />
        <Typography variant="h6" component="div">
          Exam AI
        </Typography>
      </Box>
      <Divider />
      <List>
        {navItems.map((item) => (
          <ListItem button key={item.name} component={Link} to={item.path}>
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText primary={item.name} />
          </ListItem>
        ))}
      </List>
      <Divider />
      <List>
        {userMenuItems.map((item) => (
          <ListItem 
            button 
            key={item.name} 
            component={item.path ? Link : 'div'} 
            to={item.path} 
            onClick={item.action}
          >
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText primary={item.name} />
          </ListItem>
        ))}
      </List>
    </Box>
  );

  // Authentication route guard component
  const PrivateRoute = ({ children }) => {
    if (authLoading) {
      return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 5 }}>
        <Typography>Checking authentication...</Typography>
      </Box>;
    }
    
    return isAuthenticated ? children : <Navigate to="/login" />;
  };

  return (
    <UserContext.Provider value={{ user, isAuthenticated, token, login, logout, updateUser }}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Router>
          <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            <AppBar position="sticky">
              <Toolbar>
                {isMobile && (
                  <IconButton
                    color="inherit"
                    aria-label="open drawer"
                    edge="start"
                    onClick={handleDrawerToggle}
                    sx={{ mr: 2 }}
                  >
                    <MenuIcon />
                  </IconButton>
                )}
                
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <BoltIcon sx={{ mr: 1 }} />
                  <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
                    Exam AI
                  </Typography>
                </Box>
                
                <Box sx={{ flexGrow: 1 }} />
                
                {!isMobile && (
                  <Box>
                    {navItems.map((item) => (
                      <Button 
                        key={item.name} 
                        color="inherit" 
                        component={Link} 
                        to={item.path}
                        sx={{ mx: 1 }}
                        startIcon={item.icon}
                      >
                        {item.name}
                      </Button>
                    ))}
                  </Box>
                )}
                
                {isAuthenticated && (
                  <Box sx={{ display: 'flex', alignItems: 'center', ml: 2 }}>
                    <Typography variant="subtitle2" sx={{ mr: 1, display: { xs: 'none', sm: 'block' } }}>
                      {user?.name}
                    </Typography>
                    {user?.subscription?.status === 'paid' ? (
                      <Badge
                        overlap="circular"
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                        badgeContent={
                          <StarIcon sx={{ width: 16, height: 16, color: 'gold' }} />
                        }
                      >
                        <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main' }}>
                          {user?.name?.charAt(0).toUpperCase()}
                        </Avatar>
                      </Badge>
                    ) : (
                      <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main' }}>
                        {user?.name?.charAt(0).toUpperCase()}
                      </Avatar>
                    )}
                  </Box>
                )}
                
                <IconButton 
                  color="inherit"
                  aria-label="more options"
                  onClick={handleMenuOpen}
                >
                  <MoreVertIcon />
                </IconButton>
                
                <Menu
                  anchorEl={anchorEl}
                  open={Boolean(anchorEl)}
                  onClose={handleMenuClose}
                >
                  {userMenuItems.map((item) => (
                    <MenuItem 
                      key={item.name} 
                      component={item.path ? Link : 'div'}
                      to={item.path}
                      onClick={() => {
                        handleMenuClose();
                        if (item.action) item.action();
                      }}
                    >
                      <ListItemIcon>{item.icon}</ListItemIcon>
                      <ListItemText>{item.name}</ListItemText>
                    </MenuItem>
                  ))}
                  <Divider />
                  {isAuthenticated && (
                    <MenuItem onClick={handleMenuClose} component={Link} to="/quiz">
                      <ListItemIcon>
                        <QuizIcon fontSize="small" />
                      </ListItemIcon>
                      <ListItemText>Start Exam</ListItemText>
                    </MenuItem>
                  )}
                  <MenuItem onClick={() => window.open('https://github.com/yourusername/exam-ai-app', '_blank')}>
                    <ListItemIcon>
                      <GitHubIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText>GitHub</ListItemText>
                  </MenuItem>
                </Menu>
              </Toolbar>
            </AppBar>
            
            <Drawer
              variant="temporary"
              open={mobileOpen}
              onClose={handleDrawerToggle}
              ModalProps={{ keepMounted: true }}
            >
              {drawer}
            </Drawer>
            
            <Box component="main" sx={{ flexGrow: 1 }}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                
                <Route path="/quiz" element={
                  <PrivateRoute>
                    <Quiz />
                  </PrivateRoute>
                } />
                
                <Route path="/results" element={
                  <PrivateRoute>
                    <Results />
                  </PrivateRoute>
                } />
                
                <Route path="/llm" element={
                  <PrivateRoute>
                    <LLMIntegration />
                  </PrivateRoute>
                } />
                
                <Route path="/profile" element={
                  <PrivateRoute>
                    <Profile />
                  </PrivateRoute>
                } />
                
                <Route path="/history" element={
                  <PrivateRoute>
                    <ExamHistory />
                  </PrivateRoute>
                } />
                
                <Route path="/subscription" element={
                  <PrivateRoute>
                    <SubscriptionPlans />
                  </PrivateRoute>
                } />
                
                <Route path="/subscription-success" element={
                  <PrivateRoute>
                    <SubscriptionSuccess />
                  </PrivateRoute>
                } />
                
                <Route path="/subscription-cancel" element={
                  <PrivateRoute>
                    <SubscriptionCancel />
                  </PrivateRoute>
                } />
              </Routes>
            </Box>
            
            <Box 
              component="footer" 
              sx={{ 
                py: 3, 
                px: 2, 
                mt: 'auto', 
                backgroundColor: (theme) => theme.palette.grey[100],
                borderTop: '1px solid',
                borderColor: 'divider'
              }}
            >
              <Container maxWidth="lg">
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary">
                    © {new Date().getFullYear()} Exam AI - AI Generated Exams
                  </Typography>
                  <Box>
                    <IconButton 
                      color="inherit" 
                      aria-label="github"
                      onClick={() => window.open('https://github.com/yourusername/exam-ai-app', '_blank')}
                    >
                      <GitHubIcon />
                    </IconButton>
                  </Box>
                </Box>
              </Container>
            </Box>
          </Box>
        </Router>
        
        <Snackbar 
          open={notification.open} 
          autoHideDuration={6000} 
          onClose={handleCloseNotification}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert onClose={handleCloseNotification} severity={notification.severity} sx={{ width: '100%' }}>
            {notification.message}
          </Alert>
        </Snackbar>
      </ThemeProvider>
    </UserContext.Provider>
  );
}

export default App;