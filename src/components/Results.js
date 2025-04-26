import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Container,
  Typography,
  Box,
  Button,
  Paper,
  List,
  ListItem,
  ListItemText,
  Divider,
  Chip
} from '@mui/material';
import examData from '../final_exam.json';

function Results() {
  const location = useLocation();
  const navigate = useNavigate();
  const { score, results, answers } = location.state || {};
  
  // Handle both array format and object format with nested questions array
  const questions = Array.isArray(examData) ? examData : (examData.questions || []);

  const getGrade = (score) => {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  };

  const getScoreColor = (score) => {
    if (score >= 90) return 'success';
    if (score >= 80) return 'info';
    if (score >= 70) return 'warning';
    return 'error';
  };

  if (!location.state) {
    return (
      <Container maxWidth="md">
        <Box sx={{ py: 4, textAlign: 'center' }}>
          <Typography variant="h5" gutterBottom>
            No results available
          </Typography>
          <Button
            variant="contained"
            color="primary"
            onClick={() => navigate('/')}
          >
            Return to Home
          </Button>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="md">
      <Box sx={{ py: 4 }}>
        <Paper elevation={3} sx={{ p: 3, mb: 3 }}>
          <Typography variant="h4" gutterBottom align="center">
            Exam Results
          </Typography>
          
          <Box sx={{ display: 'flex', justifyContent: 'center', mb: 3 }}>
            <Chip
              label={`${score.toFixed(1)}% - Grade ${getGrade(score)}`}
              color={getScoreColor(score)}
              sx={{ fontSize: '1.2rem', padding: '1rem' }}
            />
          </Box>
          
          <Typography variant="h6" gutterBottom>
            Question Review
          </Typography>
          
          <List>
            {questions.map((question, index) => {
              const result = results[index] || { score: 0, feedback: 'No answer provided' };
              const userAnswer = answers[index] || 'No answer provided';
              // Support both answer and correctAnswer fields for compatibility
              const correctAnswer = question.answer || question.correctAnswer || '';
              
              return (
                <React.Fragment key={index}>
                  <ListItem alignItems="flex-start">
                    <ListItemText
                      primary={
                        <Typography variant="subtitle1" gutterBottom>
                          Question {index + 1}: {question.question}
                        </Typography>
                      }
                      secondary={
                        <Box sx={{ mt: 1 }}>
                          <Typography variant="body2" color="text.secondary">
                            Your Answer: {userAnswer}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            Correct Answer: {correctAnswer}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            Score: {result.score.toFixed(1)} / {result.maxScore}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            Feedback: {result.feedback}
                          </Typography>
                        </Box>
                      }
                    />
                  </ListItem>
                  {index < questions.length - 1 && <Divider />}
                </React.Fragment>
              );
            })}
          </List>
        </Paper>
        
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Button
            variant="contained"
            color="primary"
            onClick={() => navigate('/')}
          >
            Return to Home
          </Button>
        </Box>
      </Box>
    </Container>
  );
}

export default Results;