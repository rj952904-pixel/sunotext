# SunoText

SunoText is a responsive AI text-to-speech web app built with FastAPI and plain HTML, CSS, and JavaScript. It uses the ElevenLabs multilingual speech API; the API key stays on the server.

## Features
- English, Hindi, Marathi and multilingual text input
- Provider voice library
- Natural, Romantic, Storytelling and Calm voice presets
- MP3 playback and download
- 1,500-character input limit
- Basic per-IP rate limit (8 generation requests per minute)

## Run locally
1. Create a virtual environment and install dependencies:
   `pip install -r requirements.txt`
2. Set your provider key as an environment variable named `ELEVENLABS_API_KEY`.
3. Start the server:
   `uvicorn main:app --reload`
4. Open http://127.0.0.1:8000

## Deploy on Render
- Runtime: Python
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Region: Singapore
- Health check: `/api/health`
- Add `ELEVENLABS_API_KEY` under the service's Environment settings, then redeploy.

The Render free instance may sleep after inactivity. Provider usage and billing/limits are controlled by your ElevenLabs account.

## API
- `GET /api/health`
- `GET /api/voices`
- `POST /api/generate` with JSON: `{"text":"Hello","voice_id":"...","preset":"natural","language":"English"}`

## Security notes
Never commit API keys or put them in browser JavaScript. The current in-memory rate limiter is suitable as a starter guard for a single instance, not a substitute for a distributed abuse-prevention system.
