import os
import time
import logging
from collections import defaultdict, deque
from typing import Deque

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, StreamingResponse
import edge_tts
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("sunotext")

app = FastAPI(title="SunoText API", version="1.2.0")
app.mount("/static", StaticFiles(directory="static"), name="static")

API_KEY = os.getenv("ELEVENLABS_API_KEY", "").strip()
BASE_URL = "https://api.elevenlabs.io/v1"
requests_by_ip: dict[str, Deque[float]] = defaultdict(deque)
RATE_LIMIT = 8
RATE_WINDOW_SECONDS = 60
EDGE_SUPPORTED = ("en-", "hi-", "mr-", "es-", "fr-", "de-")


def enforce_rate_limit(ip: str) -> None:
    now = time.time()
    window = requests_by_ip[ip]
    while window and now - window[0] > RATE_WINDOW_SECONDS:
        window.popleft()
    if len(window) >= RATE_LIMIT:
        raise HTTPException(
            status_code=429,
            detail="You've reached SunoText's short-term safety limit. Please wait about a minute before generating again.",
            headers={"Retry-After": str(max(1, int(RATE_WINDOW_SECONDS - (now - window[0]))))},
        )
    window.append(now)


def provider_error(response: httpx.Response) -> HTTPException:
    """Translate provider failures into actionable, safe messages."""
    status = response.status_code
    try:
        payload = response.json()
        detail = payload.get("detail", payload.get("message", ""))
        if isinstance(detail, dict):
            detail = detail.get("message") or detail.get("status") or str(detail)
        if not isinstance(detail, str):
            detail = str(detail) if detail else ""
    except (ValueError, TypeError):
        detail = response.text[:240] if response.text else ""
    logger.warning("ElevenLabs API returned HTTP %s: %s", status, detail[:300])

    if status == 401:
        message = "ElevenLabs rejected the API key. Check that the key is active and correctly configured in Render."
    elif status == 403:
        message = "This ElevenLabs account or API key does not have permission for this request. Check your plan and key permissions."
    elif status == 404:
        message = "The selected voice was not found or is unavailable to this account. Choose another voice and try again."
    elif status == 429:
        message = "ElevenLabs rate limit or credit allowance reached. Check your account usage and subscription; waiting will only help if this is a temporary rate limit."
    elif status in (400, 422):
        message = "ElevenLabs could not process this text or voice setting. Try shorter text or another voice."
    elif status >= 500:
        message = "ElevenLabs is temporarily unavailable. Please wait a moment and try again."
    else:
        message = "Speech generation failed at ElevenLabs. Please check your account and try again."

    if detail:
        message += f" Provider detail: {detail[:240]}"
    return HTTPException(status_code=429 if status == 429 else 502, detail=message)


@app.get("/")
async def home():
    return FileResponse("static/index.html")


@app.get("/api/health")
async def health():
    return {"status": "ok", "provider_configured": bool(API_KEY), "free_mp3_provider": "edge-tts"}



@app.get("/api/edge-voices")
async def edge_voices():
    try:
        voices = await edge_tts.list_voices()
        return {"voices": [{"voice_id": v["ShortName"], "name": v["FriendlyName"], "gender": v.get("Gender", ""), "locale": v.get("Locale", "")} for v in voices if v.get("Locale", "").startswith(EDGE_SUPPORTED)]}
    except Exception as exc:
        logger.exception("Could not load free MP3 voices")
        raise HTTPException(status_code=502, detail="The free voice catalogue is temporarily unavailable. Please try again.") from exc


class FreeSpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    voice_id: str = Field(min_length=3, max_length=100)
    preset: str = Field(default="natural", pattern="^(natural|romantic|storytelling|calm)$")
    language: str = Field(default="English", max_length=30)
    speed: float = Field(default=1.0, ge=0.7, le=1.2)
    pitch_hz: int = Field(default=0, ge=-20, le=20)
    volume: int = Field(default=100, ge=0, le=100)
    emotion: str = Field(default="neutral", pattern="^(neutral|romantic|sad|happy|dramatic|motivational|calm)$")
    intensity: int = Field(default=50, ge=0, le=100)


@app.post("/api/generate-free")
async def generate_free(payload: FreeSpeechRequest, request: Request):
    enforce_rate_limit(request.client.host if request.client else "unknown")
    if not payload.text.strip():
        raise HTTPException(status_code=400, detail="Please enter some text.")
    try:
        available = await edge_tts.list_voices()
        allowed = {v["ShortName"] for v in available if v.get("Locale", "").startswith(EDGE_SUPPORTED)}
        if payload.voice_id not in allowed:
            raise HTTPException(status_code=400, detail="That voice is not in the supported voice library. Refresh the voice list.")
        preset_rate = {"natural": 1.0, "romantic": 0.95, "storytelling": 0.92, "calm": 0.88}[payload.preset]
        preset_pitch = {"natural": 0, "romantic": 2, "storytelling": 0, "calm": -2}[payload.preset]
        emotion_level = payload.intensity / 100
        emotion_rate = {"neutral": 1.0, "romantic": 0.97, "sad": 0.88, "happy": 1.08, "dramatic": 0.94, "motivational": 1.06, "calm": 0.90}[payload.emotion]
        emotion_pitch = {"neutral": 0, "romantic": 3, "sad": -3, "happy": 2, "dramatic": -1, "motivational": 1, "calm": -2}[payload.emotion]
        rate_percent = round((preset_rate * payload.speed * (1 + (emotion_rate - 1) * emotion_level) - 1) * 100)
        pitch_value = payload.pitch_hz + preset_pitch + round(emotion_pitch * emotion_level)
        volume_percent = payload.volume - 100
        rate = f"{rate_percent:+d}%"
        pitch = f"{pitch_value:+d}Hz"
        volume = f"{volume_percent:+d}%"
        communicator = edge_tts.Communicate(
            payload.text.strip(), payload.voice_id, rate=rate, pitch=pitch, volume=volume
        )
        audio = bytearray()
        async for chunk in communicator.stream():
            if chunk["type"] == "audio":
                audio.extend(chunk["data"])
        if not audio:
            raise HTTPException(status_code=502, detail="The free speech service returned no audio. Please try again.")
        return StreamingResponse(iter([bytes(audio)]), media_type="audio/mpeg", headers={"Content-Disposition": 'attachment; filename="sunotext-free-audio.mp3"'})
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Free MP3 generation failed")
        raise HTTPException(status_code=502, detail="Free MP3 generation is temporarily unavailable. Please retry or use Device voice mode.") from exc

@app.get("/api/voices")
async def voices():
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Speech provider is not configured. Add ELEVENLABS_API_KEY in Render Environment settings.")
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(f"{BASE_URL}/voices", headers={"xi-api-key": API_KEY})
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="The voice library took too long to respond. Please refresh and try again.")
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Could not connect to ElevenLabs. Please try again shortly.")
    if response.status_code >= 400:
        raise provider_error(response)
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
    speed: float = Field(default=1.0, ge=0.7, le=1.2)
    pitch_hz: int = Field(default=0, ge=-20, le=20)
    volume: int = Field(default=100, ge=0, le=100)
    emotion: str = Field(default="neutral", pattern="^(neutral|romantic|sad|happy|dramatic|motivational|calm)$")
    intensity: int = Field(default=50, ge=0, le=100)


@app.post("/api/generate")
async def generate(payload: SpeechRequest, request: Request):
    enforce_rate_limit(request.client.host if request.client else "unknown")
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Speech generation is not configured. Add ELEVENLABS_API_KEY in Render Environment settings.")
    if payload.voice_id.endswith("Neural") and "-" in payload.voice_id:
        raise HTTPException(
            status_code=400,
            detail="This is a Free MP3 Studio voice, not an ElevenLabs voice. Select 'Free MP3 Studio · Neural voices' as the speech provider."
        )
    if not payload.text.strip():
        raise HTTPException(status_code=400, detail="Please enter some text.")

    settings = {
        "natural": {"stability": 0.55, "similarity_boost": 0.75, "style": 0.0},
        "romantic": {"stability": 0.42, "similarity_boost": 0.80, "style": 0.35},
        "storytelling": {"stability": 0.48, "similarity_boost": 0.78, "style": 0.25},
        "calm": {"stability": 0.72, "similarity_boost": 0.72, "style": 0.0},
    }
    emotion_level = payload.intensity / 100
    emotion_settings = {
        "neutral": {"stability": 0.55, "style": 0.0},
        "romantic": {"stability": 0.44, "style": 0.35},
        "sad": {"stability": 0.68, "style": 0.12},
        "happy": {"stability": 0.40, "style": 0.42},
        "dramatic": {"stability": 0.38, "style": 0.48},
        "motivational": {"stability": 0.42, "style": 0.38},
        "calm": {"stability": 0.72, "style": 0.0},
    }[payload.emotion]
    base_settings = settings[payload.preset]
    voice_settings = {
        "stability": base_settings["stability"] + (emotion_settings["stability"] - base_settings["stability"]) * emotion_level,
        "similarity_boost": base_settings["similarity_boost"],
        "style": base_settings["style"] + (emotion_settings["style"] - base_settings["style"]) * emotion_level,
        "speed": payload.speed,
    }
    body = {
        "text": payload.text.strip(),
        "model_id": "eleven_multilingual_v2",
        "voice_settings": voice_settings,
    }
    headers = {"xi-api-key": API_KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"}
    try:
        async with httpx.AsyncClient(timeout=90) as client:
            response = await client.post(
                f"{BASE_URL}/text-to-speech/{payload.voice_id}",
                params={"output_format": "mp3_44100_128"},
                headers=headers,
                json=body,
            )
    except httpx.TimeoutException as exc:
        logger.warning("ElevenLabs generation timed out: %s", type(exc).__name__)
        raise HTTPException(status_code=504, detail="ElevenLabs took too long to generate audio. Try a shorter script or try again later.")
    except httpx.HTTPError as exc:
        logger.exception("ElevenLabs connection error during generation")
        raise HTTPException(status_code=502, detail="SunoText could not connect to ElevenLabs. Check provider availability and try again.")

    if response.status_code >= 400:
        raise provider_error(response)

    return StreamingResponse(
        iter([response.content]),
        media_type="audio/mpeg",
        headers={"Content-Disposition": 'attachment; filename="sunotext-audio.mp3"'},
    )


# AI Shayari & Script Writer — Gemini API stays server-side.
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/" + GEMINI_MODEL + ":generateContent"


class WriterRequest(BaseModel):
    content_type: str = Field(default="shayari", pattern="^(shayari|reel|story|caption)$")
    language: str = Field(default="Hindi", pattern="^(Hindi|Marathi|English|Hinglish)$")
    mood: str = Field(default="Romantic", max_length=40)
    length: str = Field(default="Medium", pattern="^(Short|Medium|Long)$")
    topic: str = Field(min_length=2, max_length=500)


@app.get("/api/writer-status")
async def writer_status():
    return {
        "configured": bool(GEMINI_API_KEY),
        "provider": "Gemini" if GEMINI_API_KEY else None,
        "model": GEMINI_MODEL if GEMINI_API_KEY else None,
    }


@app.post("/api/write")
async def write_content(payload: WriterRequest, request: Request):
    enforce_rate_limit(request.client.host if request.client else "unknown")
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="AI Writer is not configured yet. Add GEMINI_API_KEY in Render Environment settings and redeploy.",
        )

    formats = {
        "shayari": "original shayari/poetry with natural rhythm and memorable lines",
        "reel": "an engaging short-form Instagram Reel voiceover script with a strong opening hook",
        "story": "an original short story with a clear beginning, emotional development and satisfying ending",
        "caption": "a concise, engaging social-media caption",
    }
    length_guidance = {
        "Short": "Keep it brief: about 2–4 lines or 40–70 words.",
        "Medium": "Create a balanced draft: about 6–10 lines or 80–140 words.",
        "Long": "Create a developed draft: about 12–18 lines or 150–230 words.",
    }
    prompt = (
        "You are the creative writing assistant inside SunoText, a voiceover and creator studio. "
        "Create original content; do not copy famous poems, song lyrics, or copyrighted passages. "
        "Write in the requested language and script: Hindi in Devanagari, Marathi in Devanagari, "
        "English in English, and Hinglish in natural Roman Hindi. "
        "Avoid clichés where possible, keep the wording natural for spoken narration, and use line breaks "
        "that make the result easy to read aloud. Return only the finished draft, with no title, explanation, "
        "markdown fences, or commentary unless a title is naturally part of the requested format.\n\n"
        f"Content type: {formats[payload.content_type]}\n"
        f"Language: {payload.language}\n"
        f"Mood: {payload.mood}\n"
        f"Length: {length_guidance[payload.length]}\n"
        f"User's idea: {payload.topic.strip()}"
    )
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"maxOutputTokens": 1200},
    }
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                GEMINI_URL,
                headers={"x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json"},
                json=body,
            )
    except httpx.TimeoutException as exc:
        logger.warning("Gemini writer request timed out")
        raise HTTPException(status_code=504, detail="AI writing took too long. Please try again.") from exc
    except httpx.HTTPError as exc:
        logger.exception("Could not connect to Gemini")
        raise HTTPException(status_code=502, detail="Could not connect to the AI writing service. Please try again.") from exc

    if response.status_code >= 400:
        # Keep the provider's diagnostic message in server logs so we can
        # distinguish invalid model, key, request, quota and project-access errors.
        try:
            provider_payload = response.json()
            provider_error_data = provider_payload.get("error", {}) if isinstance(provider_payload, dict) else {}
            provider_message = provider_error_data.get("message", "") if isinstance(provider_error_data, dict) else ""
            provider_status = provider_error_data.get("status", "") if isinstance(provider_error_data, dict) else ""
            provider_code = provider_error_data.get("code", response.status_code) if isinstance(provider_error_data, dict) else response.status_code
        except (ValueError, TypeError):
            provider_message, provider_status, provider_code = "", "", response.status_code
        safe_provider_message = str(provider_message).replace("\\n", " ")[:500]
        logger.warning(
            "Gemini writer API error http=%s provider_code=%s provider_status=%s message=%s",
            response.status_code, provider_code, provider_status, safe_provider_message or "(no message)"
        )
        if response.status_code in (401, 403):
            message, code = "Gemini rejected the configured API key or this project does not have access. Check the key and Google AI Studio project permissions.", 502
        elif response.status_code == 429:
            message, code = "Gemini usage limit reached. Check your Google AI Studio quota or try again later.", 429
        elif response.status_code == 400:
            message, code = "Gemini rejected the request. Provider says: " + (safe_provider_message or "No diagnostic message was returned."), 502
        elif response.status_code == 404:
            message, code = "The configured Gemini model was not found or is unavailable: " + (safe_provider_message or GEMINI_MODEL), 502
        elif response.status_code >= 500:
            message, code = "Gemini is temporarily unavailable. Please try again shortly. " + safe_provider_message, 502
        else:
            message, code = "The AI writing service returned an error. " + safe_provider_message, 502
        raise HTTPException(status_code=code, detail=message)

    try:
        data = response.json()
        parts = data["candidates"][0]["content"]["parts"]
        generated_text = "\n".join(
            part.get("text", "").strip()
            for part in parts
            if isinstance(part, dict) and part.get("text", "").strip()
        ).strip()
    except (KeyError, IndexError, TypeError, ValueError):
        generated_text = ""

    if not generated_text:
        logger.warning("Gemini returned no usable writer text")
        raise HTTPException(status_code=502, detail="The AI service returned an empty draft. Please try again.")
    return {"text": generated_text, "provider": "Gemini", "model": GEMINI_MODEL}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=int(os.getenv("PORT", "10000")))
