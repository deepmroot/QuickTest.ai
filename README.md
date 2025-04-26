# AI Generated Exam Application

This application is a comprehensive exam system, featuring automatic question generation and answer checking using an LLM (like Mistral).

## Features

- Multiple choice questions
- Fill-in-the-blank questions
- Short answer questions
- Long answer questions
- Automatic question generation using a configured LLM
- Intelligent answer checking (for non-MCQ)
- Real-time feedback (for non-MCQ)
- Configurable exam timer
- Detailed results review
- Source material upload (.txt, .docx, .pptx)

## Prerequisites

- Node.js (v14 or higher)
- npm (v6 or higher)
- Python (v3.8 or higher) (if using the local Mistral setup script)
- A running instance of an Ollama-compatible LLM API (e.g., Ollama with Mistral)

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd exam-ai-app
```

2. Install dependencies:
```bash
npm install
```

3. Set up LLM API:
   Ensure your Ollama (or compatible) server is running and accessible. By default, the app tries to connect to `http://localhost:11434/api/generate`.

   *(Optional) Local Mistral Setup Script:*
   If you want to run a basic Mistral API server locally using Python, you can use the provided scripts (requires Python and `pip`).
   
   For Linux/Mac:
   ```bash
   chmod +x setup_mistral.sh
   ./setup_mistral.sh
   ```
   
   For Windows:
   ```
   setup_mistral.bat
   ```
   This script sets up a Python virtual environment, installs dependencies (`fastapi`, `uvicorn`, `transformers`, `torch`), and runs a simple FastAPI server (`mistral_server.py`) that wraps the Mistral model.

4. Configure the application:
   - Open the application in your browser
   - Navigate to the "Exam Creation" page
   - Verify or update your LLM API endpoint (default: http://localhost:11434/api/generate)
   - Select the desired model available on your server.

## Running the Application

1. Start the development server (frontend and backend concurrently):
```bash
npm run dev
```

2. Build for production:
```bash
npm run build
```

3. Start the production server:
```bash
npm start
```

The application will typically be available at `http://localhost:3000` (client) and the server runs on `http://localhost:5002`.

## Project Structure

- `src/` - React frontend components
  - `components/` - React components
  - `final_exam.json` - Generated exam questions data
- `server.js` - Express backend server
- `package.json` - Project dependencies and scripts
- `setup_mistral.sh` - Script to set up a local Mistral API server on Linux/Mac
- `setup_mistral.bat` - Script to set up a local Mistral API server on Windows
- `mistral_server.py` - FastAPI server for local Mistral integration (used by setup scripts)

## API Endpoints (Backend - server.js)

- `POST /api/upload-file` - Upload source material file (.txt, .docx, .pptx)
- `POST /api/save-questions` - Save generated questions (used internally by generate)
- `POST /api/check-answer` - Check student answers using the configured LLM
- `POST /api/generate-questions` - Generate new exam questions using the configured LLM

## Using the Exam Creation Feature

1. **Configure Model**: Set the API endpoint and select the model.
2. **Upload Source (Optional)**: Upload a .txt, .docx, or .pptx file as reference material.
3. **Define Topics (Optional)**: Specify key topics for the exam.
4. **Configure Exam**: Set the number of questions, time limit, difficulty, and question types.
5. **Generate Exam**: Click the button to generate questions. The app will save them to `src/final_exam.json` and redirect you to the exam start page.

## Answer Checking

- Multiple choice questions are checked directly.
- Fill-in-the-blank, short answer, and long answer questions are sent to the configured LLM API for grading and feedback.

## Contributing

1. Fork the repository
2. Create your feature branch
3. Commit your changes
4. Push to the branch
5. Create a new Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.