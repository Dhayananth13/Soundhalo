"""
SoundHalo Local Python FastAPI Inference Server.

Run with:
    uvicorn main:app --host 127.0.0.1 --port 8000

Set PYTHON_INFERENCE_URL=http://127.0.0.1:8000 in the web app environment to
route real audio classifications to this local YAMNet microservice.
"""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from classifier import YamnetClassifier
from mqtt_publisher import MqttPublisher
from raspberry_pi_adapter import RaspberryPiAdapter

app = FastAPI(title="SoundHalo Python Inference Service", version="1.0.0")

allowed_origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)

classifier = YamnetClassifier()
mqtt_publisher = MqttPublisher()
pi_adapter = RaspberryPiAdapter()


class AudioClassifyRequest(BaseModel):
    audio_base64: str
    mime_type: Optional[str] = "audio/wav"


class DeviceAlertRequest(BaseModel):
    device_id: str = "soundhalo-pi-001"
    sound: str
    priority: str
    confidence: float
    visual_alert: str
    haptic_pattern: str
    timestamp: Optional[str] = None


@app.get("/api/health")
def health() -> dict:
    return {
        "ok": True,
        "service": "soundhalo-python-yamnet",
        "model_loaded": classifier.is_loaded,
        "model_name": "yamnet-tfhub-v1" if classifier.is_loaded else None,
        "model_error": classifier.load_error,
        "raspberry_pi_gpio": pi_adapter.available,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/audio/classify")
def classify(req: AudioClassifyRequest) -> dict:
    if not classifier.is_loaded:
        raise HTTPException(
            status_code=503,
            detail=f"YAMNet model is not loaded: {classifier.load_error}",
        )
    try:
        result = classifier.classify_base64(req.audio_base64)
        return {
            "category": result.category,
            "raw_label": result.raw_label,
            "confidence": result.confidence,
            "explanation": result.explanation,
            "model_name": result.model_name,
            "top_candidates": result.top_candidates,
        }
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/device/alert")
def device_alert(req: DeviceAlertRequest) -> dict:
    payload = req.model_dump()
    if not payload["timestamp"]:
        payload["timestamp"] = datetime.now(timezone.utc).isoformat()
    mqtt_result = mqtt_publisher.publish_alert(payload)
    hw_result = pi_adapter.trigger(req.visual_alert, req.haptic_pattern)
    return {"mqtt": mqtt_result, "hardware": hw_result}
