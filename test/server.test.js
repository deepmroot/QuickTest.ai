const request = require('supertest');
const app = require('../server'); // Adjust the path if needed
const fetch = require('node-fetch'); // Import node-fetch to mock it

// Mock the node-fetch module
jest.mock('node-fetch');

const { Response } = jest.requireActual('node-fetch');

describe('Server Endpoints', () => {
  beforeEach(() => {
    // Reset the mock before each test
    fetch.mockClear();
  });

  it('should upload a file and extract text', async () => {
    // ... existing test code ...
    // No fetch call in this endpoint's current logic
    const response = await request(app)
      .post('/api/upload-file')
      .attach('file', Buffer.from('Sample text file content'), 'sample.txt');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.content).toContain('Sample text file content');
  });

  it('should save questions to final_exam.json', async () => {
    // ... existing test code ...
    // No fetch call in this endpoint
    const questions = [
      { type: 'mcq', question: 'What is Node.js?', answer: 'A JavaScript runtime' }
    ];

    const response = await request(app)
      .post('/api/save-questions')
      .send({ questions });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('Questions saved successfully');
  });

  it('should check an answer for MCQ', async () => {
    // ... existing test code ...
    // Fetch is NOT called for MCQ type in the current logic
    const question = {
      type: 'mcq',
      question: 'What is Node.js?',
      answer: 'A JavaScript runtime'
    };

    const response = await request(app)
      .post('/api/check-answer')
      .send({ question, userAnswer: 'A JavaScript runtime' });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.score).toBe(100);
    expect(response.body.feedback).toContain('Correct!');
    expect(fetch).not.toHaveBeenCalled(); // Ensure fetch wasn't called for MCQ
  });

  it('should generate questions using Ollama', async () => {
    // Set up the mock response for this specific test
    const mockApiResponse = JSON.stringify({
      response: JSON.stringify([
        { type: 'mcq', question: 'Mock question?', options: ['A', 'B', 'C', 'D'], answer: 'A', points: 2 }
      ])
    });
    // Use the Response object from the actual node-fetch
    fetch.mockResolvedValueOnce(new Response(mockApiResponse, { status: 200 }));

    const config = {
      ollamaEndpoint: 'http://localhost:11434/api/generate', // URL doesn't matter much now, fetch is mocked
      modelName: 'mistral',
      config: {
        numQuestions: 1, // Reduced for mock simplicity
        difficulty: 'medium',
        questionTypes: { mcq: true },
        topics: ['Node.js'],
        sourceContent: 'Node.js is a JavaScript runtime.',
        timeLimit: 60
      }
    };

    const response = await request(app)
      .post('/api/generate-questions')
      .send(config);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.questions).toBeInstanceOf(Array);
    expect(response.body.questions.length).toBeGreaterThan(0);
    expect(fetch).toHaveBeenCalledTimes(1); // Verify fetch was called
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:11434/api/generate', // Check the URL
      expect.objectContaining({ // Check the request options
        method: 'POST',
        body: expect.stringContaining('"model":"mistral"') // Check if model name is in the body
      })
    );
  });
});