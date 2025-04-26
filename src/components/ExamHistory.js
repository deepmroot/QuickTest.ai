import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Container,
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Card,
  CardContent,
  CardActions,
  Grid,
  Divider,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle
} from '@mui/material';
import {
  Delete as DeleteIcon,
  PlayArrow as PlayArrowIcon,
  History as HistoryIcon,
  ContentCopy as ContentCopyIcon
} from '@mui/icons-material';
import { UserContext } from '../App';

function ExamHistory() {
  const { token } = useContext(UserContext);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [exams, setExams] = useState([]);
  const [error, setError] = useState('');
  const [selectedExam, setSelectedExam] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  useEffect(() => {
    fetchExams();
  }, [token]);

  const fetchExams = async () => {
    setLoading(true);
    try {
      // Use relative URL for API call
      const response = await fetch('/api/exams/history', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to fetch exams');
      }

      setExams(data.exams || []);
    } catch (err) {
      console.error('Error fetching exam history:', err);
      setError(err.message || 'Failed to load exam history');
    } finally {
      setLoading(false);
    }
  };

  const handleStartExam = (examId) => {
    // Fetch exam details using relative URL before navigating (optional, depends on Quiz component logic)
    // Example: fetch(`/api/exams/${examId}`).then(...) 
    navigate(`/quiz?examId=${examId}`);
  };

  const handleCopyExam = async (examId) => {
    try {
      // Use relative URL for API call
      const response = await fetch(`/api/exams/${examId}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to fetch exam details');
      }

      // Create a copy of the exam using relative URL
      const copyResponse = await fetch('/api/exams/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          examTitle: `Copy of ${data.exam.examTitle}`,
          subject: data.exam.subject,
          questions: data.exam.questions,
          config: data.exam.config
        })
      });

      const copyData = await copyResponse.json();

      if (!copyResponse.ok) {
        throw new Error(copyData.message || 'Failed to copy exam');
      }

      // Refresh the exam list
      fetchExams();
    } catch (err) {
      console.error('Error copying exam:', err);
      setError(err.message || 'Failed to copy exam');
    }
  };

  const handleDeleteClick = (exam) => {
    setSelectedExam(exam);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!selectedExam) return;

    try {
      // Use relative URL for API call
      const response = await fetch(`/api/exams/${selectedExam.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to delete exam');
      }

      // Remove the deleted exam from the list
      setExams(exams.filter(exam => exam.id !== selectedExam.id));
      setDeleteDialogOpen(false);
      setSelectedExam(null);
    } catch (err) {
      console.error('Error deleting exam:', err);
      setError(err.message || 'Failed to delete exam');
      setDeleteDialogOpen(false);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteDialogOpen(false);
    setSelectedExam(null);
  };

  // Format date for display
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Get difficulty color
  const getDifficultyColor = (difficulty) => {
    switch (difficulty?.toLowerCase()) {
      case 'easy': return 'success';
      case 'medium': return 'warning';
      case 'hard': return 'error';
      default: return 'default';
    }
  };

  return (
    <Container maxWidth="lg">
      <Box sx={{ mt: 5, mb: 5 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h4" component="h1">
            Exam History
          </Typography>
          <Button 
            variant="contained" 
            color="primary"
            onClick={() => navigate('/llm')}
          >
            Create New Exam
          </Button>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
            <CircularProgress />
          </Box>
        ) : exams.length === 0 ? (
          <Paper sx={{ p: 4, textAlign: 'center' }}>
            <HistoryIcon sx={{ fontSize: 60, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h5" gutterBottom>
              No Exam History
            </Typography>
            <Typography variant="body1" paragraph>
              You haven't created any exams yet. Generate your first exam to get started.
            </Typography>
            <Button 
              variant="contained"
              color="primary"
              onClick={() => navigate('/llm')}
            >
              Create Your First Exam
            </Button>
          </Paper>
        ) : (
          <Grid container spacing={3}>
            {exams.map((exam) => (
              <Grid item xs={12} md={6} key={exam.id}>
                <Card variant="outlined">
                  <CardContent>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                      <Typography variant="h6" component="div" noWrap sx={{ maxWidth: '80%' }}>
                        {exam.title}
                      </Typography>
                      <Chip 
                        label={exam.subject} 
                        size="small"
                        color="primary"
                        variant="outlined"
                      />
                    </Box>
                    
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      Created: {formatDate(exam.createdAt)}
                    </Typography>
                    
                    <Divider sx={{ my: 1 }} />
                    
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box>
                        <Chip 
                          label={`${exam.config?.difficulty || 'Medium'} difficulty`}
                          size="small"
                          color={getDifficultyColor(exam.config?.difficulty)}
                          sx={{ mr: 1, mb: 1 }}
                        />
                        <Chip 
                          label={`${exam.config?.totalQuestions || 0} questions`}
                          size="small"
                          sx={{ mr: 1, mb: 1 }}
                        />
                        <Chip 
                          label={`${exam.config?.timeLimit || 'No'} time limit`}
                          size="small"
                          sx={{ mb: 1 }}
                        />
                      </Box>
                    </Box>
                    
                    {exam.attemptCount > 0 && (
                      <Box sx={{ mt: 2 }}>
                        <Typography variant="body2">
                          <strong>Attempts:</strong> {exam.attemptCount}
                        </Typography>
                        {exam.bestScore !== null && (
                          <Typography variant="body2">
                            <strong>Best Score:</strong> {exam.bestScore}%
                          </Typography>
                        )}
                        <Typography variant="body2">
                          <strong>Last taken:</strong> {formatDate(exam.lastAttemptDate)}
                        </Typography>
                      </Box>
                    )}
                  </CardContent>
                  <CardActions sx={{ justifyContent: 'space-between', px: 2, pb: 2 }}>
                    <Box>
                      <IconButton 
                        size="small" 
                        color="error"
                        onClick={() => handleDeleteClick(exam)}
                        title="Delete exam"
                      >
                        <DeleteIcon />
                      </IconButton>
                      <IconButton 
                        size="small"
                        color="primary"
                        onClick={() => handleCopyExam(exam.id)}
                        title="Duplicate exam"
                      >
                        <ContentCopyIcon />
                      </IconButton>
                    </Box>
                    <Button
                      variant="contained"
                      color="primary"
                      size="small"
                      startIcon={<PlayArrowIcon />}
                      onClick={() => handleStartExam(exam.id)}
                    >
                      Take Exam
                    </Button>
                  </CardActions>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </Box>

      {/* Confirmation Dialog for Delete */}
      <Dialog
        open={deleteDialogOpen}
        onClose={handleDeleteCancel}
      >
        <DialogTitle>Delete Exam</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete "{selectedExam?.title}"? This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteCancel}>Cancel</Button>
          <Button onClick={handleDeleteConfirm} color="error" autoFocus>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

export default ExamHistory;