import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Container, 
  Typography, 
  Button, 
  Box, 
  Paper,
  Grid,
  Card,
  CardContent,
  CardActions,
  Divider,
  Chip,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  CircularProgress
} from '@mui/material';
import QuizIcon from '@mui/icons-material/Quiz';
import SchoolIcon from '@mui/icons-material/School';
import TimerIcon from '@mui/icons-material/Timer';
import SettingsIcon from '@mui/icons-material/Settings';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HelpIcon from '@mui/icons-material/Help';
import BuildIcon from '@mui/icons-material/Build';

function Home() {
  const navigate = useNavigate();
  const [examInfo, setExamInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch exam configuration if it exists
    const fetchExamInfo = async () => {
      try {
        // Add cache-busting query parameter
        const response = await fetch(`/final_exam.json?t=${Date.now()}`); 
        if (response.ok) {
          const data = await response.json();
          // Handle both old array format and new object format with questions array
          const questions = Array.isArray(data) ? data : (data.questions || []);
          
          setExamInfo({
            total: questions.length || 0,
            types: countQuestionTypes(questions),
            ready: questions.length > 0,
            timeLimit: data.config?.timeLimit || 90
          });
        } else {
          setExamInfo({ ready: false, total: 0, types: {}, timeLimit: 90 });
        }
      } catch (error) {
        console.error('Error fetching exam info:', error);
        setExamInfo({ ready: false, total: 0, types: {}, timeLimit: 90 });
      } finally {
        setLoading(false);
      }
    };

    fetchExamInfo();
  }, []);

  const countQuestionTypes = (questions) => {
    const typeCounts = {};
    if (Array.isArray(questions)) {
      questions.forEach(q => {
        typeCounts[q.type] = (typeCounts[q.type] || 0) + 1;
      });
    }
    return typeCounts;
  };

  const getTypeLabel = (type) => {
    switch(type) {
      case 'mcq': return 'Multiple Choice';
      case 'fill-in-blank': return 'Fill in the Blank';
      case 'short-answer': return 'Short Answer';
      case 'long-answer': return 'Long Answer';
      case 'diagram': return 'Diagram Questions';
      default: return type;
    }
  };

  return (
    <Container maxWidth="lg">
      <Box sx={{ py: 5 }}>
        <Grid container spacing={4}>
          {/* Header Section */}
          <Grid item xs={12}>
            <Box sx={{ textAlign: 'center', mb: 4 }}>
              <SchoolIcon sx={{ fontSize: 60, color: 'primary.main', mb: 2 }} />
              <Typography variant="h3" component="h1" gutterBottom fontWeight="bold">
                AI Generated Exam
              </Typography>
              <Typography variant="h6" color="text.secondary" sx={{ maxWidth: 700, mx: 'auto' }}>
                Test your knowledge with this AI-generated exam
              </Typography>
            </Box>
          </Grid>

          {/* Status Card */}
          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent sx={{ pb: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <QuizIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h5" component="h2">Exam Status</Typography>
                </Box>
                
                <Divider sx={{ mb: 3 }} />
                
                {loading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                    <CircularProgress />
                  </Box>
                ) : examInfo?.ready ? (
                  <>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <CheckCircleIcon color="success" sx={{ mr: 1 }} />
                      <Typography variant="body1" color="success.main">
                        Your exam is ready to take!
                      </Typography>
                    </Box>
                    
                    <Typography variant="body1" gutterBottom>
                      Total Questions: <Chip label={examInfo.total} color="primary" size="small" />
                    </Typography>

                    <Typography variant="body2" gutterBottom sx={{ mt: 2, mb: 1 }}>
                      Question Types:
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                      {Object.entries(examInfo.types).map(([type, count]) => (
                        <Chip 
                          key={type} 
                          label={`${getTypeLabel(type)}: ${count}`} 
                          variant="outlined" 
                          size="small" 
                        />
                      ))}
                    </Box>
                    
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                      Time Limit: {examInfo.timeLimit} minutes
                    </Typography>
                  </>
                ) : (
                  <>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                      <BuildIcon color="warning" sx={{ mr: 1 }} />
                      <Typography variant="body1" color="warning.main">
                        No exam has been generated yet
                      </Typography>
                    </Box>
                    
                    <Typography variant="body2" gutterBottom>
                      To create a new exam, go to the Exam Creation page and generate questions.
                    </Typography>

                    <Button 
                      variant="outlined" 
                      onClick={() => navigate('/llm')}
                      startIcon={<SettingsIcon />}
                      sx={{ mt: 2 }}
                    >
                      Generate New Exam
                    </Button>
                  </>
                )}
              </CardContent>
              
              <CardActions sx={{ p: 2, pt: 0 }}>
                {examInfo?.ready && (
                  <Button 
                    variant="contained" 
                    fullWidth
                    size="large"
                    onClick={() => navigate('/quiz')}
                    startIcon={<QuizIcon />}
                  >
                    Start Exam
                  </Button>
                )}
              </CardActions>
            </Card>
          </Grid>
          
          {/* Exam Info Card */}
          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <HelpIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h5" component="h2">About the Exam</Typography>
                </Box>
                
                <Divider sx={{ mb: 3 }} />
                
                <List sx={{ mb: 0 }}>
                  <ListItem sx={{ px: 0 }}>
                    <ListItemIcon sx={{ minWidth: 40 }}>
                      <TimerIcon color="primary" />
                    </ListItemIcon>
                    <ListItemText 
                      primary="Time Management" 
                      secondary={`You'll have ${examInfo?.timeLimit || 'the configured time'} minutes to complete the exam. Pace yourself accordingly.`}
                    />
                  </ListItem>
                  
                  <ListItem sx={{ px: 0 }}>
                    <ListItemIcon sx={{ minWidth: 40 }}>
                      <CheckCircleIcon color="primary" />
                    </ListItemIcon>
                    <ListItemText 
                      primary="Question Types" 
                      secondary="The exam includes multiple choice, fill-in-the-blank, short answer, and long answer questions."
                    />
                  </ListItem>
                  
                  <ListItem sx={{ px: 0 }}>
                    <ListItemIcon sx={{ minWidth: 40 }}>
                      <SchoolIcon color="primary" />
                    </ListItemIcon>
                    <ListItemText 
                      primary="Grading" 
                      secondary="Multiple choice and fill-in-the-blank answers are automatically graded. Short and long answers are evaluated by AI."
                    />
                  </ListItem>
                  
                  <ListItem sx={{ px: 0, pb: 0 }}>
                    <ListItemIcon sx={{ minWidth: 40 }}>
                      <BuildIcon color="primary" />
                    </ListItemIcon>
                    <ListItemText 
                      primary="Customization" 
                      secondary="Create your own custom exams using the Exam Creation page with your own content."
                    />
                  </ListItem>
                </List>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Box>
    </Container>
  );
}

export default Home;