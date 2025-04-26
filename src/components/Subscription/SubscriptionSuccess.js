import React, { useEffect, useState, useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Container,
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Alert,
  Divider
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { UserContext } from '../../App';

function SubscriptionSuccess() {
  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { token, updateUser } = useContext(UserContext);

  useEffect(() => {
    const verifySubscription = async () => {
      try {
        // Get session ID from URL query params
        const params = new URLSearchParams(location.search);
        const sessionId = params.get('session_id');

        if (!sessionId) {
          setError('Invalid session information');
          setLoading(false);
          return;
        }

        // Verify with backend
        const response = await fetch('http://localhost:5001/api/payments/verify-session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ sessionId })
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Failed to verify subscription');
        }

        // Update user context with new subscription status
        if (data.user) {
          updateUser(data.user);
        }

        setSuccess(true);
      } catch (err) {
        console.error('Subscription verification error:', err);
        setError(err.message || 'Failed to verify subscription status');
      } finally {
        setLoading(false);
      }
    };

    // Only verify if we have a token
    if (token) {
      verifySubscription();
    } else {
      setError('Authentication required');
      setLoading(false);
    }
  }, [location, token, updateUser]);

  // User can proceed even if verification fails
  // since webhook might update the status later
  const handleContinue = () => {
    navigate('/llm');
  };

  return (
    <Container maxWidth="sm">
      <Box sx={{ mt: 8, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <Paper elevation={3} sx={{ p: 4, width: '100%', textAlign: 'center' }}>
          {loading ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 4 }}>
              <CircularProgress sx={{ mb: 2 }} />
              <Typography variant="h6">
                Verifying your subscription...
              </Typography>
            </Box>
          ) : error ? (
            <>
              <Alert severity="warning" sx={{ mb: 3 }}>
                {error}
              </Alert>
              <Typography variant="h5" gutterBottom>
                Thank you for subscribing!
              </Typography>
              <Typography variant="body1" paragraph>
                Your subscription is being processed. It may take a few minutes to activate. 
                You can continue using the application in the meantime.
              </Typography>
            </>
          ) : (
            <>
              <CheckCircleIcon color="success" sx={{ fontSize: 60, mb: 2 }} />
              <Typography variant="h4" gutterBottom>
                Subscription Confirmed!
              </Typography>
              <Typography variant="body1" paragraph>
                Thank you for subscribing to Exam AI Premium! Your account has been successfully upgraded.
              </Typography>
              <Divider sx={{ my: 2 }} />
              <Typography variant="h6" gutterBottom>
                You now have access to:
              </Typography>
              <Box sx={{ textAlign: 'left', pl: 2 }}>
                <Typography variant="body1" paragraph>
                  • Unlimited exam generations
                </Typography>
                <Typography variant="body1" paragraph>
                  • Premium AI models (OpenAI, Anthropic)
                </Typography>
                <Typography variant="body1" paragraph>
                  • All premium features
                </Typography>
              </Box>
            </>
          )}

          <Box sx={{ mt: 4 }}>
            <Button
              variant="contained"
              color="primary"
              size="large"
              onClick={handleContinue}
            >
              Start Creating Exams
            </Button>
          </Box>
        </Paper>
      </Box>
    </Container>
  );
}

export default SubscriptionSuccess;