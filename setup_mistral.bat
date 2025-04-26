@echo off
echo Setting up Mistral API...

REM Create a virtual environment
python -m venv mistral_env

REM Activate the virtual environment
call mistral_env\Scripts\activate.bat

REM Install the required packages
pip install fastapi uvicorn transformers torch

REM Create a simple FastAPI server for Mistral
echo from fastapi import FastAPI, HTTPException > mistral_server.py
echo from pydantic import BaseModel >> mistral_server.py
echo from transformers import AutoModelForCausalLM, AutoTokenizer >> mistral_server.py
echo import torch >> mistral_server.py
echo import json >> mistral_server.py
echo. >> mistral_server.py
echo app = FastAPI() >> mistral_server.py
echo. >> mistral_server.py
echo # Load the Mistral model and tokenizer >> mistral_server.py
echo model_name = "mistralai/Mistral-7B-Instruct-v0.2" >> mistral_server.py
echo tokenizer = AutoTokenizer.from_pretrained(model_name) >> mistral_server.py
echo model = AutoModelForCausalLM.from_pretrained(model_name, torch_dtype=torch.float16, device_map="auto") >> mistral_server.py
echo. >> mistral_server.py
echo class ChatRequest(BaseModel): >> mistral_server.py
echo     model: str >> mistral_server.py
echo     messages: list >> mistral_server.py
echo     temperature: float = 0.7 >> mistral_server.py
echo     max_tokens: int = 1000 >> mistral_server.py
echo. >> mistral_server.py
echo @app.post("/v1/chat/completions") >> mistral_server.py
echo async def chat_completion(request: ChatRequest): >> mistral_server.py
echo     try: >> mistral_server.py
echo         # Format the messages for the model >> mistral_server.py
echo         formatted_messages = "" >> mistral_server.py
echo         for msg in request.messages: >> mistral_server.py
echo             role = msg["role"] >> mistral_server.py
echo             content = msg["content"] >> mistral_server.py
echo             if role == "system": >> mistral_server.py
echo                 formatted_messages += f"<s>[INST] <<SYS>>\n{content}\n<</SYS>>\n\n" >> mistral_server.py
echo             elif role == "user": >> mistral_server.py
echo                 formatted_messages += f"{content} [/INST]" >> mistral_server.py
echo             elif role == "assistant": >> mistral_server.py
echo                 formatted_messages += f"{content}</s>" >> mistral_server.py
echo. >> mistral_server.py
echo         # Generate the response >> mistral_server.py
echo         inputs = tokenizer(formatted_messages, return_tensors="pt").to(model.device) >> mistral_server.py
echo         outputs = model.generate( >> mistral_server.py
echo             **inputs, >> mistral_server.py
echo             max_new_tokens=request.max_tokens, >> mistral_server.py
echo             temperature=request.temperature, >> mistral_server.py
echo             do_sample=True >> mistral_server.py
echo         ) >> mistral_server.py
echo         response = tokenizer.decode(outputs[0], skip_special_tokens=True) >> mistral_server.py
echo. >> mistral_server.py
echo         # Extract the assistant's response >> mistral_server.py
echo         assistant_response = response.split("[/INST]")[-1].strip() >> mistral_server.py
echo. >> mistral_server.py
echo         # Format the response >> mistral_server.py
echo         return { >> mistral_server.py
echo             "choices": [ >> mistral_server.py
echo                 { >> mistral_server.py
echo                     "message": { >> mistral_server.py
echo                         "role": "assistant", >> mistral_server.py
echo                         "content": assistant_response >> mistral_server.py
echo                     } >> mistral_server.py
echo                 } >> mistral_server.py
echo             ] >> mistral_server.py
echo         } >> mistral_server.py
echo     except Exception as e: >> mistral_server.py
echo         raise HTTPException(status_code=500, detail=str(e)) >> mistral_server.py
echo. >> mistral_server.py
echo if __name__ == "__main__": >> mistral_server.py
echo     import uvicorn >> mistral_server.py
echo     uvicorn.run(app, host="0.0.0.0", port=8000) >> mistral_server.py

REM Run the server
python mistral_server.py 