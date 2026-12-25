"""
SoundHalo Raspberry Pi GPIO Adapter.

Separate hardware module for LED halo rings and haptic vibration motors.
Automatically falls back to software-only logging when RPi.GPIO is unavailable.
"""

from __future__ import annotations

import time
from typing import Dict, List

HAPTIC_SEGMENTS_MS: Dict[str, List[int]] = {
    "two_short": [180, 120, 180],
    "three_short": [140, 100, 140, 100, 140],
    "urgent_pulses": [260, 90, 260, 90, 260, 90, 420],
    "gentle_repeat": [240, 180, 240, 180, 240],
    "three_urgent": [300, 90, 300, 90, 300],
    "single_soft": [150],
}


class RaspberryPiAdapter:
    def __init__(self, motor_pin: int = 18, led_pin: int = 12) -> None:
        self.motor_pin = motor_pin
        self.led_pin = led_pin
        self.gpio = None
        self.available = False
        try:
            import RPi.GPIO as GPIO  # type: ignore

            self.gpio = GPIO
            self.gpio.setmode(GPIO.BCM)
            self.gpio.setup(self.motor_pin, GPIO.OUT)
            self.gpio.setup(self.led_pin, GPIO.OUT)
            self.available = True
        except Exception:  # noqa: BLE001
            self.available = False

    def trigger(self, visual_alert: str, haptic_pattern: str) -> Dict[str, object]:
        segments = HAPTIC_SEGMENTS_MS.get(haptic_pattern, HAPTIC_SEGMENTS_MS["single_soft"])
        if not self.available or self.gpio is None:
            return {
                "hardware_executed": False,
                "mode": "software_only",
                "visual_alert": visual_alert,
                "haptic_pattern": haptic_pattern,
                "segments_ms": segments,
            }

        self.gpio.output(self.led_pin, self.gpio.HIGH)
        for index, duration_ms in enumerate(segments):
            state = self.gpio.HIGH if index % 2 == 0 else self.gpio.LOW
            self.gpio.output(self.motor_pin, state)
            time.sleep(duration_ms / 1000.0)
        self.gpio.output(self.motor_pin, self.gpio.LOW)
        self.gpio.output(self.led_pin, self.gpio.LOW)
        return {
            "hardware_executed": True,
            "mode": "raspberry_pi_gpio",
            "visual_alert": visual_alert,
            "haptic_pattern": haptic_pattern,
        }

    def cleanup(self) -> None:
        if self.available and self.gpio is not None:
            self.gpio.cleanup()
