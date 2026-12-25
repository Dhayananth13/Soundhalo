"""
SoundHalo Environmental Sound Classification Service (YAMNet / TensorFlow Hub).

This module loads Google's pretrained YAMNet model when TensorFlow and
tensorflow_hub are installed. It never returns fabricated predictions when the
model cannot be loaded — instead it exposes an honest unavailable status.
"""

from __future__ import annotations

import base64
import csv
import io
import os
from dataclasses import dataclass
from typing import List, Optional, Tuple

import numpy as np

YAMNET_MODEL_URL = os.getenv("YAMNET_MODEL_URL", "https://tfhub.dev/google/yamnet/1")
TARGET_SAMPLE_RATE = 16000

LABEL_CATEGORY_KEYWORDS: List[Tuple[str, List[str]]] = [
    (
        "fire_alarm",
        [
            "fire alarm",
            "smoke detector",
            "smoke alarm",
            "fire engine",
            "siren",
            "civil defense",
            "alarm",
        ],
    ),
    ("doorbell", ["doorbell", "ding-dong", "chime", "buzzer"]),
    ("vehicle_horn", ["vehicle horn", "car horn", "honking", "toot", "air horn"]),
    ("baby_crying", ["baby cry", "infant cry", "crying, sobbing", "wail"]),
    ("glass_breaking", ["glass", "shatter", "smash"]),
]


@dataclass
class PredictionResult:
    category: str
    raw_label: str
    confidence: float
    explanation: str
    model_name: str
    top_candidates: List[dict]


def map_label_to_category(raw_label: str) -> str:
    lower = raw_label.strip().lower()
    for category, keywords in LABEL_CATEGORY_KEYWORDS:
        if any(keyword in lower for keyword in keywords):
            return category
    return "unknown"


class YamnetClassifier:
    def __init__(self) -> None:
        self.model = None
        self.class_names: List[str] = []
        self.load_error: Optional[str] = None
        self._try_load()

    def _try_load(self) -> None:
        try:
            import tensorflow as tf  # type: ignore
            import tensorflow_hub as hub  # type: ignore

            self.model = hub.load(YAMNET_MODEL_URL)
            class_map_path = self.model.class_map_path().numpy().decode("utf-8")
            with tf.io.gfile.GFile(class_map_path) as f:
                reader = csv.DictReader(f)
                self.class_names = [row["display_name"] for row in reader]
            self.load_error = None
        except Exception as exc:  # noqa: BLE001
            self.model = None
            self.class_names = []
            self.load_error = str(exc)

    @property
    def is_loaded(self) -> bool:
        return self.model is not None and len(self.class_names) > 0

    def _decode_audio(self, audio_bytes: bytes) -> Tuple[np.ndarray, int]:
        import soundfile as sf  # type: ignore
        from scipy.signal import resample  # type: ignore

        waveform, sr = sf.read(io.BytesIO(audio_bytes), dtype="float32")
        if waveform.ndim > 1:
            waveform = np.mean(waveform, axis=1)
        if sr != TARGET_SAMPLE_RATE and len(waveform) > 0:
            num_samples = int(round(len(waveform) * TARGET_SAMPLE_RATE / sr))
            waveform = resample(waveform, max(1, num_samples)).astype(np.float32)
        return waveform, TARGET_SAMPLE_RATE

    def classify_base64(self, audio_base64: str) -> PredictionResult:
        if not self.is_loaded:
            raise RuntimeError(
                f"YAMNet model is not loaded: {self.load_error or 'missing dependencies'}"
            )

        audio_bytes = base64.b64decode(audio_base64)
        waveform, _ = self._decode_audio(audio_bytes)
        if waveform.size < TARGET_SAMPLE_RATE * 0.25:
            raise ValueError("Audio clip is too short for reliable classification (min 0.25s).")

        scores, _, _ = self.model(waveform)
        mean_scores = np.mean(scores.numpy(), axis=0)
        top_indices = np.argsort(mean_scores)[::-1][:5]

        top_candidates = [
            {
                "label": self.class_names[int(idx)],
                "confidence": round(float(mean_scores[int(idx)]), 4),
            }
            for idx in top_indices
        ]

        best = top_candidates[0]
        category = map_label_to_category(best["label"])
        return PredictionResult(
            category=category,
            raw_label=best["label"],
            confidence=best["confidence"],
            explanation=f"YAMNet top prediction was '{best['label']}' ({round(best['confidence'] * 100)}%).",
            model_name="yamnet-tfhub-v1",
            top_candidates=top_candidates,
        )
