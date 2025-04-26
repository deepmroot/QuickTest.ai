import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Container,
  Typography,
  Box,
  Button,
  Radio,
  RadioGroup,
  FormControlLabel,
  FormControl,
  TextField,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  Alert,
  Chip
} from '@mui/material';
import examData from '../final_exam.json';

function Quiz() {
  const navigate = useNavigate();
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState((examData.config?.timeLimit || 90) * 60); // Use config time or default to 90 minutes
  const [showDialog, setShowDialog] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Handle both array format and object format with nested questions array
  const questions = Array.isArray(examData) ? examData : (examData.questions || []);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prevTime) => {
        if (prevTime <= 0) {
          clearInterval(timer);
          handleSubmit();
          return 0;
        }
        return prevTime - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes
      .toString()
      .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleAnswerChange = (event) => {
    const { value } = event.target;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion]: value,
    }));
  };

  const handleNext = () => {
    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion((prev) => prev + 1);
    }
  };

  const handlePrevious = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion((prev) => prev - 1);
    }
  };

  const checkAnswer = async (question, userAnswer) => {
    try {
      // Use relative URL for API call and correct port/path
      const response = await fetch('/api/check-answer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
          // Note: Authentication might be needed here depending on backend setup
          // 'Authorization': `Bearer ${token}` 
        },
        body: JSON.stringify({
          question,
          userAnswer
          // Pass model info if needed by backend
          // modelProvider: 'ollama', 
          // modelName: 'mistral:latest' 
        })
      });

      if (!response.ok) {
        throw new Error('Failed to check answer');
      }

      const data = await response.json();
      return {
        score: data.score,
        feedback: data.feedback
      };
    } catch (error) {
      console.error('Error checking answer:', error);
      return {
        score: 0,
        feedback: `Error checking answer: ${error.message}`
      };
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);

    try {
      const results = {};
      let totalScore = 0;
      let maxScore = 0;

      for (let i = 0; i < questions.length; i++) {
        const question = questions[i];
        const userAnswer = answers[i] || '';

        // Support both answer and correctAnswer fields for compatibility
        const correctAnswer = question.answer || question.correctAnswer;

        if (question.type === 'mcq') {
          // For MCQ, direct comparison
          const isCorrect = userAnswer === correctAnswer;
          results[i] = {
            score: isCorrect ? 2 : 0,
            maxScore: 2,
            feedback: isCorrect ? 'Correct!' : 'Incorrect.'
          };
        } else {
          // For other question types, use Ollama to check
          const result = await checkAnswer(question, userAnswer);
          const score = (result.score / 100) * (question.type === 'fill-in-blank' ? 3 : 5);
          results[i] = {
            score,
            maxScore: question.type === 'fill-in-blank' ? 3 : 5,
            feedback: result.feedback
          };
        }

        totalScore += results[i].score;
        maxScore += results[i].maxScore;
      }

      const finalScore = (totalScore / maxScore) * 100;
      navigate('/results', { 
        state: { 
          score: finalScore, 
          results,
          answers
        } 
      });
    } catch (error) {
      setError(`Error submitting exam: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSubmit = () => {
    setShowDialog(false);
    handleSubmit();
  };

  const getQuestionTypeLabel = (type) => {
    switch (type) {
      case 'mcq':
        return 'Multiple Choice Question';
      case 'fill-in-blank':
        return 'Fill in the Blank';
      case 'short-answer':
        return 'Short Answer';
      case 'long-answer':
        return 'Long Answer';
      case 'diagram':
        return 'Diagram Question';
      default:
        return 'Question';
    }
  };

  const question = questions[currentQuestion];

  if (!question) {
    return (
      <Container maxWidth="md">
        <Box sx={{ py: 4 }}>
          <Alert severity="error">
            No questions available. Please generate questions first.
          </Alert>
          <Button
            variant="contained"
            color="primary"
            onClick={() => navigate('/llm')}
            sx={{ mt: 2 }}
          >
            Generate Questions
          </Button>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="md">
      <Box sx={{ py: 4 }}>
        <Paper elevation={3} sx={{ p: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
            <Typography variant="h5">
              Question {currentQuestion + 1} of {questions.length}
            </Typography>
            <Typography variant="h5" color="primary">
              Time Left: {formatTime(timeLeft)}
            </Typography>
          </Box>

          <Box sx={{ mb: 3 }}>
            <Chip 
              label={getQuestionTypeLabel(question.type)}
              color="primary"
              sx={{ mb: 2 }}
            />
            <Typography variant="h6" gutterBottom>
              {question.question}
            </Typography>
          </Box>

          {question.type === 'mcq' ? (
            <FormControl component="fieldset" sx={{ width: '100%' }}>
              <RadioGroup
                value={answers[currentQuestion] || ''}
                onChange={handleAnswerChange}
              >
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {question.options.map((option, index) => (
                    <Paper 
                      key={index} 
                      variant="outlined"
                      sx={{ 
                        '&:hover': { 
                          bgcolor: 'action.hover' 
                        }
                      }}
                    >
                      <FormControlLabel
                        value={option}
                        control={<Radio />}
                        label={option}
                        sx={{ 
                          width: '100%', 
                          m: 0,
                          p: 1
                        }}
                      />
                    </Paper>
                  ))}
                </Box>
              </RadioGroup>
            </FormControl>
          ) : (
            <TextField
              fullWidth
              multiline
              rows={question.type === 'long-answer' ? 6 : 3}
              value={answers[currentQuestion] || ''}
              onChange={handleAnswerChange}
              variant="outlined"
              margin="normal"
              placeholder={
                question.type === 'fill-in-blank' 
                  ? 'Type the word or phrase that fits in the blank'
                  : question.type === 'short-answer'
                  ? 'Write a brief answer (2-3 sentences)'
                  : 'Write a detailed answer'
              }
            />
          )}

          <Box sx={{ mt: 3, display: 'flex', justifyContent: 'space-between' }}>
            <Button
              variant="contained"
              onClick={handlePrevious}
              disabled={currentQuestion === 0}
            >
              Previous
            </Button>
            <Button
              variant="contained"
              onClick={handleNext}
              disabled={currentQuestion === questions.length - 1}
            >
              Next
            </Button>
          </Box>

          <Box sx={{ mt: 3, display: 'flex', justifyContent: 'center' }}>
            <Button
              variant="contained"
              color="primary"
              onClick={() => setShowDialog(true)}
              disabled={loading}
            >
              Submit Exam
            </Button>
          </Box>

          {loading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
              <CircularProgress />
            </Box>
          )}

          {error && (
            <Alert severity="error" sx={{ mt: 3 }}>
              {error}
            </Alert>
          )}
        </Paper>
      </Box>

      <Dialog open={showDialog} onClose={() => setShowDialog(false)}>
        <DialogTitle>Confirm Submission</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to submit your exam? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowDialog(false)}>Cancel</Button>
          <Button onClick={handleConfirmSubmit} color="primary">
            Submit
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

export default Quiz;