#!/bin/bash

# Create a virtual environment
python -m venv mistral_env

# Activate the virtual environment
source mistral_env/bin/activate

# Install the required packages
pip install fastapi uvicorn transformers torch

# Create a simple FastAPI server for Mistral
cat > mistral_server.py << 'EOL'
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from transformers import AutoModelForCausalLM, AutoTokenizer
import torch
import json

app = FastAPI()

# Load the Mistral model and tokenizer
model_name = "mistralai/Mistral-7B-Instruct-v0.2"
tokenizer = AutoTokenizer.from_pretrained(model_name)
model = AutoModelForCausalLM.from_pretrained(model_name, torch_dtype=torch.float16, device_map="auto")

class ChatRequest(BaseModel):
    model: str
    messages: list
    temperature: float = 0.7
    max_tokens: int = 1000

@app.post("/v1/chat/completions")
async def chat_completion(request: ChatRequest):
    try:
        # Format the messages for the model
        formatted_messages = ""
        for msg in request.messages:
            role = msg["role"]
            content = msg["content"]
            if role == "system":
                formatted_messages += f"<s>[INST] <<SYS>>\n{content}\n<</SYS>>\n\n"
            elif role == "user":
                formatted_messages += f"{content} [/INST]"
            elif role == "assistant":
                formatted_messages += f"{content}</s>"
        
        # Generate the response
        inputs = tokenizer(formatted_messages, return_tensors="pt").to(model.device)
        outputs = model.generate(
            **inputs,
            max_new_tokens=request.max_tokens,
            temperature=request.temperature,
            do_sample=True
        )
        response = tokenizer.decode(outputs[0], skip_special_tokens=True)
        
        # Extract the assistant's response
        assistant_response = response.split("[/INST]")[-1].strip()
        
        # Format the response
        return {
            "choices": [
                {
                    "message": {
                        "role": "assistant",
                        "content": assistant_response
                    }
                }
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
EOL

# Run the server
python mistral_server.py 