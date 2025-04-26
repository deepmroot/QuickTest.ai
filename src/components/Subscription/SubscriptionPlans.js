import React, { useState, useContext } from 'react';
import {
  Container,
  Box,
  Typography,
  Paper,
  Button,
  Grid,
  Card,
  CardContent,
  CardActions,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Alert,
  CircularProgress
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import StarIcon from '@mui/icons-material/Star';
import { UserContext } from '../../App';
import { useNavigate } from 'react-router-dom';

function SubscriptionPlans() {
  const { user, token } = useContext(UserContext);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isPremium = user?.subscription?.status === 'paid' && 
                   user?.subscription?.expiresAt && 
                   new Date(user.subscription.expiresAt) > new Date();

  const handleSubscribe = async () => {
    setLoading(true);
    setError('');

    try {
      // Use relative URL for API call
      const response = await fetch('/api/payments/create-subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({})
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to create subscription');
      }

      // Redirect to Stripe Checkout
      window.location.href = data.url;
    } catch (err) {
      setError(err.message || 'Failed to process subscription request');
      setLoading(false);
    }
  };

  return (
    <Container maxWidth="md">
      <Box sx={{ mt: 5, mb: 5 }}>
        <Typography variant="h4" component="h1" gutterBottom>
          Subscription Plans
        </Typography>
        
        {error && (
          <Alert severity="error" sx={{ mb: 3 }}>
            {error}
          </Alert>
        )}

        <Typography variant="body1" paragraph>
          Choose the plan that works best for you. Upgrade to Premium for unlimited exam generations and access to advanced AI models.
        </Typography>

        <Grid container spacing={4} sx={{ mt: 2 }}>
          {/* Free Plan Card */}
          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flexGrow: 1 }}>
                <Typography gutterBottom variant="h5" component="div">
                  Free Plan
                </Typography>
                <Typography variant="h4" color="text.secondary" sx={{ mb: 2 }}>
                  $0
                </Typography>
                <Divider sx={{ my: 2 }} />
                <List dense>
                  <ListItem>
                    <ListItemIcon>
                      <CheckIcon color="success" />
                    </ListItemIcon>
                    <ListItemText primary="3 exam generations per month" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CheckIcon color="success" />
                    </ListItemIcon>
                    <ListItemText primary="Access to local Ollama models" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CheckIcon color="success" />
                    </ListItemIcon>
                    <ListItemText primary="Basic exam history" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CloseIcon color="error" />
                    </ListItemIcon>
                    <ListItemText primary="Premium AI models (OpenAI, Anthropic)" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CloseIcon color="error" />
                    </ListItemIcon>
                    <ListItemText primary="Unlimited exam generations" />
                  </ListItem>
                </List>
              </CardContent>
              <CardActions sx={{ justifyContent: 'center', pb: 3 }}>
                <Button 
                  variant="outlined" 
                  disabled={true} 
                  fullWidth
                  sx={{ maxWidth: '80%' }}
                >
                  Current Plan
                </Button>
              </CardActions>
            </Card>
          </Grid>

          {/* Premium Plan Card */}
          <Grid item xs={12} md={6}>
            <Card 
              variant="elevation" 
              elevation={4} 
              sx={{ 
                height: '100%', 
                display: 'flex', 
                flexDirection: 'column',
                border: theme => `1px solid ${theme.palette.primary.main}`,
                position: 'relative',
                overflow: 'visible'
              }}
            >
              {/* Premium badge */}
              <Box 
                sx={{ 
                  position: 'absolute', 
                  top: -15, 
                  right: 20, 
                  backgroundColor: 'primary.main',
                  color: 'white',
                  py: 0.5,
                  px: 2,
                  borderRadius: 1
                }}
              >
                <Typography variant="subtitle2" fontWeight="bold">
                  BEST VALUE
                </Typography>
              </Box>

              <CardContent sx={{ flexGrow: 1 }}>
                <Typography gutterBottom variant="h5" component="div" sx={{ color: 'primary.main', display: 'flex', alignItems: 'center' }}>
                  <StarIcon sx={{ mr: 1 }} /> Premium Plan
                </Typography>
                <Typography variant="h4" color="text.primary" sx={{ mb: 0 }}>
                  $5
                </Typography>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>
                  per month
                </Typography>
                <Divider sx={{ my: 2 }} />
                <List dense>
                  <ListItem>
                    <ListItemIcon>
                      <CheckIcon color="success" />
                    </ListItemIcon>
                    <ListItemText primary="Unlimited exam generations" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CheckIcon color="success" />
                    </ListItemIcon>
                    <ListItemText primary="Access to all AI models (OpenAI, Anthropic)" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CheckIcon color="success" />
                    </ListItemIcon>
                    <ListItemText primary="Comprehensive exam history and analytics" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CheckIcon color="success" />
                    </ListItemIcon>
                    <ListItemText primary="Priority support" />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CheckIcon color="success" />
                    </ListItemIcon>
                    <ListItemText primary="Cancel anytime" />
                  </ListItem>
                </List>
              </CardContent>
              <CardActions sx={{ justifyContent: 'center', pb: 3 }}>
                <Button 
                  variant="contained" 
                  color="primary"
                  size="large"
                  onClick={handleSubscribe}
                  disabled={loading || isPremium}
                  fullWidth
                  sx={{ maxWidth: '80%' }}
                >
                  {loading ? <CircularProgress size={24} /> : 
                    isPremium ? 'Already Subscribed' : 'Subscribe Now'}
                </Button>
              </CardActions>
            </Card>
          </Grid>
        </Grid>

        <Box sx={{ mt: 5 }}>
          <Typography variant="h5" gutterBottom>
            Frequently Asked Questions
          </Typography>
          <Divider sx={{ mb: 3 }} />
          
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            How does the billing work?
          </Typography>
          <Typography variant="body1" paragraph>
            You'll be charged $5 monthly, and you can cancel at any time. Your subscription will automatically renew until canceled.
          </Typography>
          
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            Can I switch between plans?
          </Typography>
          <Typography variant="body1" paragraph>
            Yes, you can upgrade to Premium at any time. If you cancel your Premium subscription, you'll automatically revert to the Free plan at the end of your billing period.
          </Typography>
          
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            What payment methods are accepted?
          </Typography>
          <Typography variant="body1" paragraph>
            We accept all major credit cards through our secure payment processor, Stripe.
          </Typography>
          
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            Is there a refund policy?
          </Typography>
          <Typography variant="body1" paragraph>
            We don't offer refunds for partial subscription periods, but you can cancel anytime to avoid future charges.
          </Typography>
        </Box>
      </Box>
    </Container>
  );
}

export default SubscriptionPlans;