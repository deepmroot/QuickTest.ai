import React, { useState, useEffect, useRef, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Container, 
  Typography, 
  Button, 
  Box, 
  Paper,
  TextField,
  CircularProgress,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Slider,
  Chip,
  IconButton,
  Grid,
  Switch,
  FormControlLabel,
  Divider,
  Stepper,
  Step,
  StepLabel,
  Card,
  CardContent,
  Tooltip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  RadioGroup,
  Radio,
  FormLabel
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import HelpIcon from '@mui/icons-material/Help';
import InfoIcon from '@mui/icons-material/Info';
import SettingsIcon from '@mui/icons-material/Settings';
import FileUploadIcon from '@mui/icons-material/FileUpload';
import TopicIcon from '@mui/icons-material/Topic';
import TuneIcon from '@mui/icons-material/Tune';
import StarIcon from '@mui/icons-material/Star';
import { UserContext } from '../App';

const LLMIntegration = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const { user, token } = useContext(UserContext);
  
  // Model selection state
  const [selectedProvider, setSelectedProvider] = useState('ollama');
  const [selectedModel, setSelectedModel] = useState('');
  const [modelOptions, setModelOptions] = useState({
    ollama: {
      name: 'Ollama (Local)',
      description: 'Run models locally on your machine',
      available: true,
      models: ['mistral:latest']
    },
    openai: {
      name: 'OpenAI API',
      description: 'Use OpenAI\'s powerful models (requires API key)',
      available: false,
      models: []
    },
    anthropic: {
      name: 'Anthropic API',
      description: 'Use Claude models (requires API key)',
      available: false,
      models: []
    }
  });
  
  const [loading, setLoading] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const [uploadedFile, setUploadedFile] = useState(null);
  const [fileContent, setFileContent] = useState('');
  const [customTopics, setCustomTopics] = useState(['']);
  const [activeStep, setActiveStep] = useState(0);
  
  const [upgradeDialogOpen, setUpgradeDialogOpen] = useState(false);
  
  const [examConfig, setExamConfig] = useState({
    numQuestions: 10,
    timeLimit: 90,
    difficulty: 'medium',
    includeDiagrams: false,
    questionTypes: {
      mcq: true,
      fillInBlank: true,
      shortAnswer: true,
      longAnswer: true,
      diagram: false
    }
  });

  // Define steps for the stepper
  const steps = ['Model Selection', 'Source Material', 'Define Topics', 'Configure Exam'];

  // Fetch available model options based on user subscription
  useEffect(() => {
    fetchModelOptions();
  }, [token]);

  // Fetch Ollama models when Ollama provider is selected
  useEffect(() => {
    if (selectedProvider === 'ollama') {
      fetchOllamaModels();
    }
  }, [selectedProvider]);

  const fetchModelOptions = async () => {
    if (!token) return;
    
    setLoadingModels(true);
    try {
      // Use relative URL for API call
      const response = await fetch('/api/llm/options', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch model options');
      }

      const data = await response.json();
      
      if (data.success && data.options) {
        setModelOptions(data.options);
        
        // Set default model based on available providers
        if (data.options.ollama?.available && data.options.ollama?.models.length > 0) {
          setSelectedProvider('ollama');
          setSelectedModel(data.options.ollama.models[0]);
        } else if (data.options.openai?.available && data.options.openai?.models.length > 0) {
          setSelectedProvider('openai');
          setSelectedModel(data.options.openai.models[0]);
        } else if (data.options.anthropic?.available && data.options.anthropic?.models.length > 0) {
          setSelectedProvider('anthropic');
          setSelectedModel(data.options.anthropic.models[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching model options:', err);
      // Don't show error to user, just use defaults
    } finally {
      setLoadingModels(false);
    }
  };

  const fetchOllamaModels = async () => {
    setLoadingModels(true);
    try {
      const response = await fetch('http://localhost:11434/api/tags');
      if (response.ok) {
        const data = await response.json();
        if (data.models && Array.isArray(data.models)) {
          setModelOptions(prev => ({
            ...prev,
            ollama: {
              ...prev.ollama,
              models: data.models.map(model => model.name)
            }
          }));
          
          // Set the first model as selected if we don't have one yet
          if (!selectedModel && data.models.length > 0) {
            setSelectedModel(data.models[0].name);
          }
        }
      }
    } catch (error) {
      console.error('Error fetching Ollama models:', error);
      // Don't show an error message to the user as this might be expected
      // if Ollama is not running
    } finally {
      setLoadingModels(false);
    }
  };

  const handleProviderChange = (event) => {
    const newProvider = event.target.value;
    setSelectedProvider(newProvider);
    
    // Reset selected model
    if (modelOptions[newProvider]?.models.length > 0) {
      setSelectedModel(modelOptions[newProvider].models[0]);
    } else {
      setSelectedModel('');
    }
    
    // If provider requires premium and user doesn't have it, show dialog
    if (newProvider !== 'ollama' && (!user?.subscription?.status || user.subscription.status !== 'paid')) {
      setUpgradeDialogOpen(true);
      setSelectedProvider('ollama'); // Revert back to Ollama
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setUploadedFile(file);
    setError('');
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      // Use relative URL for API call
      const response = await fetch('/api/upload-file', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      const data = await response.json();

      if (data.success) {
        setFileContent(data.content);
        setSuccess('File uploaded and processed successfully!');
      } else {
        throw new Error(data.message || 'Failed to process file');
      }
    } catch (err) {
      setError('Error processing file: ' + err.message);
      setUploadedFile(null);
      setFileContent('');
    } finally {
      setLoading(false);
    }
  };

  const handleTopicChange = (index, value) => {
    const newTopics = [...customTopics];
    newTopics[index] = value;
    setCustomTopics(newTopics);
  };

  const addTopic = () => {
    setCustomTopics([...customTopics, '']);
  };

  const removeTopic = (index) => {
    const newTopics = customTopics.filter((_, i) => i !== index);
    setCustomTopics(newTopics);
  };

  const generateQuestions = async () => {
    if (!selectedModel || !selectedProvider) {
      setError('Please select a model and provider');
      return;
    }
    
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // Use relative URL for API call
      const response = await fetch('/api/generate-questions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          modelProvider: selectedProvider,
          modelName: selectedModel,
          config: {
            ...examConfig,
            topics: customTopics.filter(topic => topic.trim()),
            sourceContent: fileContent
          }
        })
      });

      const data = await response.json();

      if (data.success) {
        setSuccess('Questions generated successfully! Redirecting to Exam...');
        // Navigate to Quiz page after a short delay
        setTimeout(() => {
          navigate('/quiz');
        }, 2000);
      } else {
        if (data.requiresUpgrade) {
          setUpgradeDialogOpen(true);
        } else {
          setError(data.message || 'Failed to generate questions');
        }
      }
    } catch (error) {
      setError('Error connecting to server: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    setActiveStep((prevActiveStep) => Math.min(prevActiveStep + 1, steps.length - 1));
  };

  const handleBack = () => {
    setActiveStep((prevActiveStep) => Math.max(prevActiveStep - 1, 0));
  };

  const handleUpgradeNow = () => {
    setUpgradeDialogOpen(false);
    navigate('/subscription');
  };

  return (
    <Container maxWidth="md" sx={{ mt: 4 }}>
      <Paper elevation={3} sx={{ p: 4 }}>
        <Typography variant="h4" gutterBottom align="center" sx={{ mb: 3 }}>
          AI-Powered Exam Generator
        </Typography>
        
        <Stepper activeStep={activeStep} sx={{ mb: 4 }}>
          {steps.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {/* Step content based on activeStep */}
        {activeStep === 0 && (
          <Box>
            <Card variant="outlined" sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                  <SettingsIcon sx={{ mr: 1 }} />
                  AI Model Selection
                  <Tooltip title="Select which AI model will generate your exam questions">
                    <IconButton size="small" sx={{ ml: 1 }}>
                      <HelpIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Typography>
                
                <FormControl component="fieldset" fullWidth margin="normal">
                  <FormLabel component="legend">Model Provider</FormLabel>
                  <RadioGroup 
                    value={selectedProvider} 
                    onChange={handleProviderChange}
                    sx={{ mb: 2 }}
                  >
                    {Object.entries(modelOptions).map(([provider, options]) => (
                      <FormControlLabel
                        key={provider}
                        value={provider}
                        control={<Radio />}
                        label={
                          <Box sx={{ display: 'flex', alignItems: 'center' }}>
                            {options.name}
                            {(provider === 'openai' || provider === 'anthropic') && (
                              <Chip 
                                icon={<StarIcon />} 
                                label="Premium" 
                                size="small" 
                                color="primary"
                                variant="outlined"
                                sx={{ ml: 1 }}
                              />
                            )}
                            {!options.available && (
                              <Tooltip title="Requires Premium subscription">
                                <Box sx={{ ml: 1, fontSize: '0.75rem', color: 'text.secondary' }}>
                                  (Requires Premium)
                                </Box>
                              </Tooltip>
                            )}
                          </Box>
                        }
                        disabled={!options.available || loadingModels}
                      />
                    ))}
                  </RadioGroup>

                  <FormControl fullWidth margin="normal">
                    <InputLabel>Model</InputLabel>
                    <Select
                      value={selectedModel}
                      onChange={(e) => setSelectedModel(e.target.value)}
                      label="Model"
                      disabled={loadingModels}
                      endAdornment={
                        loadingModels && <CircularProgress size={20} sx={{ mr: 2 }} />
                      }
                    >
                      {modelOptions[selectedProvider]?.models.map(model => (
                        <MenuItem key={model} value={model}>{model}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <Typography variant="body2" color="text.secondary" sx={{ mt: 2, mb: 1 }}>
                    {modelOptions[selectedProvider]?.description || 'Select a model provider'}
                  </Typography>
                  
                  {selectedProvider === 'ollama' && (
                    <Button 
                      variant="outlined" 
                      onClick={fetchOllamaModels} 
                      sx={{ mt: 2 }}
                      startIcon={loadingModels ? <CircularProgress size={20} /> : undefined}
                      disabled={loadingModels}
                    >
                      Refresh Ollama Models
                    </Button>
                  )}
                </FormControl>
              </CardContent>
            </Card>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
              <Button
                variant="contained"
                onClick={handleNext}
              >
                Next
              </Button>
            </Box>
          </Box>
        )}

        {activeStep === 1 && (
          <Box>
            <Card variant="outlined" sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                  <FileUploadIcon sx={{ mr: 1 }} />
                  Source Material
                  <Tooltip title="Upload lecture notes, textbooks, or any reference material">
                    <IconButton size="small" sx={{ ml: 1 }}>
                      <HelpIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Typography>

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                  accept=".txt,.docx,.pptx"
                />

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                  <Button
                    variant="outlined"
                    startIcon={<CloudUploadIcon />}
                    onClick={() => fileInputRef.current.click()}
                    disabled={loading}
                  >
                    Upload File
                  </Button>
                  {uploadedFile && (
                    <Chip
                      label={uploadedFile.name}
                      onDelete={() => {
                        setUploadedFile(null);
                        setFileContent('');
                      }}
                      color="primary"
                    />
                  )}
                </Box>
                
                {fileContent && (
                  <Accordion>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                      <Typography>Preview Source Content</Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Box sx={{ maxHeight: '200px', overflow: 'auto', p: 2, bgcolor: 'background.paper', borderRadius: 1 }}>
                        <Typography variant="body2" component="pre" sx={{ whiteSpace: 'pre-wrap' }}>
                          {typeof fileContent === 'string' 
                            ? (fileContent.length > 2000 
                                ? fileContent.substring(0, 2000) + '... (content truncated)' 
                                : fileContent)
                            : 'Preview not available for this content type.'} 
                        </Typography>
                      </Box>
                    </AccordionDetails>
                  </Accordion>
                )}
                
                <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', mt: 2 }}>
                  <InfoIcon fontSize="small" sx={{ mr: 1 }} />
                  Currently supporting .txt, .docx, and .pptx files.
                </Typography>
              </CardContent>
            </Card>

            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2 }}>
              <Button onClick={handleBack}>
                Back
              </Button>
              <Button
                variant="contained"
                onClick={handleNext}
              >
                Next
              </Button>
            </Box>
          </Box>
        )}

        {activeStep === 2 && (
          <Box>
            <Card variant="outlined" sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                  <TopicIcon sx={{ mr: 1 }} />
                  Custom Topics
                  <Tooltip title="Define specific topics that the exam should cover">
                    <IconButton size="small" sx={{ ml: 1 }}>
                      <HelpIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Typography>

                {customTopics.map((topic, index) => (
                  <Box key={index} sx={{ display: 'flex', gap: 1, mb: 1 }}>
                    <TextField
                      fullWidth
                      label={`Topic ${index + 1}`}
                      value={topic}
                      onChange={(e) => handleTopicChange(index, e.target.value)}
                      placeholder="e.g., Key concepts from Chapter 5"
                    />
                    <IconButton 
                      onClick={() => removeTopic(index)}
                      disabled={customTopics.length === 1}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </Box>
                ))}

                <Button
                  startIcon={<AddIcon />}
                  onClick={addTopic}
                  sx={{ mt: 1 }}
                >
                  Add Topic
                </Button>
              </CardContent>
            </Card>

            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2 }}>
              <Button onClick={handleBack}>
                Back
              </Button>
              <Button
                variant="contained"
                onClick={handleNext}
              >
                Next
              </Button>
            </Box>
          </Box>
        )}

        {activeStep === 3 && (
          <Box>
            <Card variant="outlined" sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                  <TuneIcon sx={{ mr: 1 }} />
                  Exam Configuration
                  <Tooltip title="Customize the number of questions, time limit, difficulty, and question types">
                    <IconButton size="small" sx={{ ml: 1 }}>
                      <HelpIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Typography>

                <Grid container spacing={3}>
                  <Grid item xs={12} sm={6}>
                    <Typography gutterBottom>Number of Questions: {examConfig.numQuestions}</Typography>
                    <Slider
                      value={examConfig.numQuestions}
                      onChange={(_, value) => setExamConfig(prev => ({ ...prev, numQuestions: value }))}
                      min={5}
                      max={50}
                      marks={[
                        { value: 5, label: '5' },
                        { value: 25, label: '25' },
                        { value: 50, label: '50' }
                      ]}
                      valueLabelDisplay="auto"
                    />
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <Typography gutterBottom>Time Limit: {examConfig.timeLimit} minutes</Typography>
                    <Slider
                      value={examConfig.timeLimit}
                      onChange={(_, value) => setExamConfig(prev => ({ ...prev, timeLimit: value }))}
                      min={30}
                      max={180}
                      marks={[
                        { value: 30, label: '30m' },
                        { value: 90, label: '90m' },
                        { value: 180, label: '180m' }
                      ]}
                      valueLabelDisplay="auto"
                    />
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth>
                      <InputLabel>Difficulty</InputLabel>
                      <Select
                        value={examConfig.difficulty}
                        onChange={(e) => setExamConfig(prev => ({ ...prev, difficulty: e.target.value }))}
                        label="Difficulty"
                      >
                        <MenuItem value="easy">Easy</MenuItem>
                        <MenuItem value="medium">Medium</MenuItem>
                        <MenuItem value="hard">Hard</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid item xs={12}>
                    <Typography variant="subtitle1" gutterBottom>
                      Question Types
                    </Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={6} sm={4}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={examConfig.questionTypes.mcq}
                              onChange={(e) => setExamConfig(prev => ({
                                ...prev,
                                questionTypes: {
                                  ...prev.questionTypes,
                                  mcq: e.target.checked
                                }
                              }))}
                            />
                          }
                          label="Multiple Choice"
                        />
                      </Grid>
                      <Grid item xs={6} sm={4}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={examConfig.questionTypes.fillInBlank}
                              onChange={(e) => setExamConfig(prev => ({
                                ...prev,
                                questionTypes: {
                                  ...prev.questionTypes,
                                  fillInBlank: e.target.checked
                                }
                              }))}
                            />
                          }
                          label="Fill in Blank"
                        />
                      </Grid>
                      <Grid item xs={6} sm={4}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={examConfig.questionTypes.shortAnswer}
                              onChange={(e) => setExamConfig(prev => ({
                                ...prev,
                                questionTypes: {
                                  ...prev.questionTypes,
                                  shortAnswer: e.target.checked
                                }
                              }))}
                            />
                          }
                          label="Short Answer"
                        />
                      </Grid>
                      <Grid item xs={6} sm={4}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={examConfig.questionTypes.longAnswer}
                              onChange={(e) => setExamConfig(prev => ({
                                ...prev,
                                questionTypes: {
                                  ...prev.questionTypes,
                                  longAnswer: e.target.checked
                                }
                              }))}
                            />
                          }
                          label="Long Answer"
                        />
                      </Grid>
                      <Grid item xs={6} sm={4}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={examConfig.questionTypes.diagram}
                              onChange={(e) => setExamConfig(prev => ({
                                ...prev,
                                questionTypes: {
                                  ...prev.questionTypes,
                                  diagram: e.target.checked
                                }
                              }))}
                            />
                          }
                          label="Diagram Questions"
                        />
                      </Grid>
                    </Grid>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>

            {/* Action Buttons */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2 }}>
              <Button onClick={handleBack}>
                Back
              </Button>
              <Button
                variant="contained"
                color="primary"
                onClick={generateQuestions}
                disabled={loading}
                sx={{ minWidth: 200 }}
              >
                {loading ? (
                  <>
                    <CircularProgress size={24} sx={{ mr: 1 }} />
                    Generating...
                  </>
                ) : (
                  'GENERATE EXAM'
                )}
              </Button>
            </Box>
          </Box>
        )}

        {error && (
          <Alert severity="error" sx={{ mt: 3 }}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mt: 3 }}>
            {success}
          </Alert>
        )}
        
        {selectedProvider === 'ollama' && (
          <Box sx={{ mt: 4, pt: 2, borderTop: '1px solid #eee' }}>
            <Typography variant="body2" color="text.secondary">
              Note: Using Ollama requires a running Ollama server. Make sure your Ollama server is running locally.
            </Typography>
          </Box>
        )}
      </Paper>
      
      {/* Premium Upgrade Dialog */}
      <Dialog
        open={upgradeDialogOpen}
        onClose={() => setUpgradeDialogOpen(false)}
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <StarIcon sx={{ color: 'primary.main', mr: 1 }} />
            Premium Feature
          </Box>
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            This feature requires a premium subscription to access professional AI models like OpenAI and Anthropic.
            Upgrade to premium for just $5/month to unlock:
          </DialogContentText>
          <Box sx={{ mt: 2, ml: 2 }}>
            <Typography variant="body1" sx={{ mb: 1, display: 'flex', alignItems: 'center' }}>
              • <Box sx={{ ml: 1 }}>Unlimited exam generations</Box>
            </Typography>
            <Typography variant="body1" sx={{ mb: 1, display: 'flex', alignItems: 'center' }}>
              • <Box sx={{ ml: 1 }}>Access to premium AI models</Box>
            </Typography>
            <Typography variant="body1" sx={{ mb: 1, display: 'flex', alignItems: 'center' }}>
              • <Box sx={{ ml: 1 }}>Better quality exam questions</Box>
            </Typography>
            <Typography variant="body1" sx={{ display: 'flex', alignItems: 'center' }}>
              • <Box sx={{ ml: 1 }}>Comprehensive exam history</Box>
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, justifyContent: 'space-between' }}>
          <Button onClick={() => setUpgradeDialogOpen(false)}>
            Continue with Free Plan
          </Button>
          <Button 
            variant="contained" 
            onClick={handleUpgradeNow}
            startIcon={<StarIcon />}
          >
            Upgrade Now
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default LLMIntegration;