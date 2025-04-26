import React, { useState, useEffect, useContext } from 'react';
import {
  Container,
  Box,
  Typography,
  Paper,
  Button,
  Divider,
  List,
  ListItem,
  ListItemText,
  Chip,
  Alert,
  CircularProgress,
  Grid
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { UserContext } from '../../App';
import StarIcon from '@mui/icons-material/Star';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';

function Profile() {
  const { user, token, logout, updateUser } = useContext(UserContext);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const navigate = useNavigate();

  // Format date for display
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  // Navigate to subscription page
  const handleUpgradeClick = () => {
    navigate('/subscription');
  };

  return (
    <Container maxWidth="md">
      <Box sx={{ mt: 5, mb: 5 }}>
        <Typography variant="h4" component="h1" gutterBottom>
          My Profile
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>
            {success}
          </Alert>
        )}

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <Paper elevation={3} sx={{ p: 3, mb: 4 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h5">Account Information</Typography>
                <Chip
                  icon={<StarIcon />}
                  label={user?.subscription?.status === 'paid' ? 'Premium' : 'Free Plan'}
                  color={user?.subscription?.status === 'paid' ? 'primary' : 'default'}
                  variant="outlined"
                />
              </Box>
              
              <Divider sx={{ mb: 2 }} />
              
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <List dense>
                    <ListItem>
                      <ListItemText primary="Name" secondary={user?.name || 'Not provided'} />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="Email" secondary={user?.email} />
                    </ListItem>
                    <ListItem>
                      <ListItemText
                        primary="Account Created"
                        secondary={formatDate(user?.createdAt)}
                      />
                    </ListItem>
                  </List>
                </Grid>
                <Grid item xs={12} md={6}>
                  <List dense>
                    <ListItem>
                      <ListItemText
                        primary="Subscription Status"
                        secondary={user?.subscription?.status === 'paid' ? 'Active Premium' : 'Free Tier'}
                      />
                    </ListItem>
                    {user?.subscription?.status === 'paid' && (
                      <ListItem>
                        <ListItemText
                          primary="Subscription Expires"
                          secondary={formatDate(user?.subscription?.expiresAt)}
                        />
                      </ListItem>
                    )}
                    {user?.subscription?.status !== 'paid' && (
                      <ListItem>
                        <ListItemText
                          primary="Free Usage"
                          secondary={`${user?.subscription?.usageCount || 0}/3 generations used this month`}
                        />
                      </ListItem>
                    )}
                  </List>
                </Grid>
              </Grid>
              
              <Box sx={{ mt: 3, display: 'flex', justifyContent: 'space-between' }}>
                {user?.subscription?.status !== 'paid' ? (
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<StarIcon />}
                    onClick={handleUpgradeClick}
                  >
                    Upgrade to Premium
                  </Button>
                ) : (
                  <Button
                    variant="outlined"
                    color="primary"
                    startIcon={<CalendarTodayIcon />}
                    onClick={handleUpgradeClick}
                  >
                    Manage Subscription
                  </Button>
                )}
                <Button 
                  variant="outlined" 
                  color="error" 
                  onClick={logout}
                >
                  Sign Out
                </Button>
              </Box>
            </Paper>

            <Paper elevation={3} sx={{ p: 3 }}>
              <Typography variant="h5" gutterBottom>
                Subscription Benefits
              </Typography>
              
              <Divider sx={{ mb: 2 }} />
              
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle1" fontWeight="bold">
                    Free Plan
                  </Typography>
                  <List dense>
                    <ListItem>
                      <ListItemText primary="• 3 exam generations per month" />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="• Access to local Ollama models" />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="• Basic exam history" />
                    </ListItem>
                  </List>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle1" fontWeight="bold">
                    Premium Plan
                  </Typography>
                  <List dense>
                    <ListItem>
                      <ListItemText primary="• Unlimited exam generations" />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="• Access to all AI models (OpenAI, Anthropic)" />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="• Comprehensive exam history and analytics" />
                    </ListItem>
                    <ListItem>
                      <ListItemText primary="• Priority support" />
                    </ListItem>
                  </List>
                </Grid>
              </Grid>
              
              {user?.subscription?.status !== 'paid' && (
                <Box sx={{ mt: 2, textAlign: 'center' }}>
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={handleUpgradeClick}
                  >
                    Upgrade Now - Only $5/month
                  </Button>
                </Box>
              )}
            </Paper>
          </>
        )}
      </Box>
    </Container>
  );
}

export default Profile;