# SoundHalo

**AI-Powered Environmental Sound Awareness & Accessibility System**

SoundHalo acts as an additional sensory layer for deaf and hard-of-hearing individuals—listening for critical environmental sounds, classifying them transparently with AI, and translating them into accessible visual and haptic alerts.

> **Important Safety Notice:** SoundHalo is an assistive awareness prototype, not a certified life-safety or emergency-warning device. AI audio classifiers can produce false positives or miss quiet/overlapping sounds. Always rely on certified smoke detectors and building emergency systems.

---

## Architecture Overview

1. **Interactive Web Application (`src/` + `server.ts`)**
   - React + TypeScript + Vite + Tailwind CSS + Recharts + Web Audio API + WebSockets.
   - Express backend (`server.ts`) with real SQLite persistence (`node:sqlite` → `data/soundhalo.db`) and live `/ws/events` WebSocket broadcasting.
   - Dual-backend AI sound classification:
     - **Local Python YAMNet Service** (when `PYTHON_INFERENCE_URL` is configured and reachable).
     - **Server-side Gemini Audio Classifier** (`gemini-helium` via `@google/genai` Interactions API when `GEMINI_API_KEY` is configured and local-only mode is disabled in Settings).
     - **Honest Unavailable State**: Never replaces failed or unavailable live AI calls with simulated predictions. Use the clearly labelled **DEMO MODE** simulator for testing alerts and haptic patterns.
   - Privacy by default: Explicit microphone permission, visible active indicator, stop-listening control, and **no raw audio recording persistence**.

2. **Optional Local Python AI & Hardware Service (`python_service/`)**
   - `main.py`: FastAPI inference server exposing `/api/health`, `/api/audio/classify`, and `/api/device/alert`.
   - `classifier.py`: Google YAMNet (`tensorflow-hub`) environmental sound classifier mapped to SoundHalo categories (`doorbell`, `vehicle_horn`, `fire_alarm`, `baby_crying`, `glass_breaking`, `unknown`).
   - `mqtt_publisher.py`: MQTT-compatible event broadcaster.
   - `raspberry_pi_adapter.py`: Raspberry Pi GPIO LED halo & vibration motor driver with automatic software-only fallback.
   - `test_audio_samples.py`: Test runner for local WAV audio files.

---

## Running the Web App

```bash
npm install
npm test        # Unit tests for Alert Intelligence, quiet hours, suppression & MQTT payload
npm run dev     # Starts Express + SQLite + WebSocket + Vite on http://localhost:3000
```

## Running the Optional Local Python YAMNet Service

```bash
cd python_service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000
```

Then set `PYTHON_INFERENCE_URL="http://127.0.0.1:8000"` in your environment and restart the web app.

## Testing with Sample Audio

```bash
cd python_service
python test_audio_samples.py samples/doorbell.wav samples/fire_alarm.wav
```

Recommended test sounds (16 kHz mono WAV, 2–4 seconds):
- Doorbell chime / buzzer
- Vehicle horn honk
- Smoke detector / fire siren
- Infant crying
- Glass breaking

## Raspberry Pi MQTT Payload Contract

```json
{
  "device_id": "soundhalo-pi-001",
  "sound": "fire_alarm",
  "priority": "critical",
  "confidence": 0.96,
  "visual_alert": "red_flash",
  "haptic_pattern": "urgent_pulses",
  "timestamp": "2026-12-24T10:00:00.000Z"
}
```
