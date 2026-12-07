import os
import time
from collections import defaultdict, deque
from typing import Deque

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

app = FastAPI(title="SunoText API", version="1.0.0")
app.mount("/static", StaticFiles(directory="static"), name="static")

API_KEY = os.getenv("ELEVENLABS_API_KEY", "").strip()
BASE_URL = "https://api.elevenlabs.io/v1"
requests_by_ip: dict[str, Deque[float]] = defaultdict(deque)


def enforce_rate_limit(ip: str) -> None:
    now = time.time()
    window = requests_by_ip[ip]
    while window and now - window[0] > 60:
        window.popleft()
    if len(window) >= 8:
        raise HTTPException(status_code=429, detail="Too many requests. Please wait a minute and try again.")
    window.append(now)


@app.get("/")
async def home():
    return FileResponse("static/index.html")


@app.get("/api/health")
async def health():
    return {"status": "ok", "provider_configured": bool(API_KEY)}


@app.get("/api/voices")
async def voices():
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Speech provider is not configured yet. Add ELEVENLABS_API_KEY in the hosting dashboard.")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(f"{BASE_URL}/voices", headers={"xi-api-key": API_KEY})
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="Could not load voices from the speech provider.")
    data = response.json()
    return {"voices": [
        {"voice_id": v.get("voice_id"), "name": v.get("name"), "category": v.get("category", "")}
        for v in data.get("voices", [])
    ]}


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    voice_id: str = Field(min_length=3, max_length=100)
    preset: str = Field(default="natural", pattern="^(natural|romantic|storytelling|calm)$")
    language: str = Field(default="English", max_length=30)


@app.post("/api/generate")
async def generate(payload: SpeechRequest, request: Request):
    enforce_rate_limit(request.client.host if request.client else "unknown")
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Speech generation is not configured yet. Add ELEVENLABS_API_KEY in the hosting dashboard.")
    if not payload.text.strip():
        raise HTTPException(status_code=400, detail="Please enter some text.")
    settings = {
        "natural": {"stability": 0.55, "similarity_boost": 0.75, "style": 0.0},
        "romantic": {"stability": 0.42, "similarity_boost": 0.80, "style": 0.35},
        "storytelling": {"stability": 0.48, "similarity_boost": 0.78, "style": 0.25},
        "calm": {"stability": 0.72, "similarity_boost": 0.72, "style": 0.0},
    }
    body = {
        "text": payload.text.strip(),
        "model_id": "eleven_multilingual_v2",
        "voice_settings": settings[payload.preset],
    }
    headers = {"xi-api-key": API_KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"}
    async with httpx.AsyncClient(timeout=90) as client:
        response = await client.post(
            f"{BASE_URL}/text-to-speech/{payload.voice_id}",
            params={"output_format": "mp3_44100_128"},
            headers=headers,
            json=body,
        )
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="Speech generation failed. Check your voice selection and provider account limits.")
    return StreamingResponse(iter([response.content]), media_type="audio/mpeg",
                             headers={"Content-Disposition": 'attachment; filename="sunotext-audio.mp3"'})


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=int(os.getenv("PORT", "10000")))
