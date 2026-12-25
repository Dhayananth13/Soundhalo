"""
Test script for running real WAV audio samples through SoundHalo's YAMNet classifier.

Usage:
    python test_audio_samples.py path/to/doorbell.wav path/to/siren.wav
"""

from __future__ import annotations

import base64
import sys
from pathlib import Path

from classifier import YamnetClassifier


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python test_audio_samples.py <wav_file_1> [wav_file_2 ...]")
        raise SystemExit(1)

    clf = YamnetClassifier()
    if not clf.is_loaded:
        print(f"YAMNet could not load: {clf.load_error}")
        print("Install dependencies from requirements.txt first.")
        raise SystemExit(2)

    for arg in sys.argv[1:]:
        path = Path(arg)
        if not path.exists():
            print(f"[SKIP] Missing file: {path}")
            continue
        encoded = base64.b64encode(path.read_bytes()).decode("ascii")
        res = clf.classify_base64(encoded)
        print(
            f"{path.name}: category={res.category} raw_label='{res.raw_label}' "
            f"confidence={res.confidence:.2f}"
        )


if __name__ == "__main__":
    main()
