"""
SoundHalo MQTT Event Publisher.

Publishes alert payloads matching the SoundHalo wearable hardware contract:
{
  "device_id": "soundhalo-pi-001",
  "sound": "fire_alarm",
  "priority": "critical",
  "confidence": 0.96,
  "visual_alert": "red_flash",
  "haptic_pattern": "urgent_pulses",
  "timestamp": "ISO-8601"
}
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict, Optional

try:
    import paho.mqtt.client as mqtt  # type: ignore
except ImportError:
    mqtt = None


class MqttPublisher:
    def __init__(
        self,
        broker_url: Optional[str] = None,
        topic: str = "soundhalo/alerts",
    ) -> None:
        self.broker_url = broker_url or os.getenv("MQTT_BROKER_URL", "")
        self.topic = topic
        self._client = None
        self.connected = False

    def publish_alert(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        if not self.broker_url or mqtt is None:
            return {
                "published": False,
                "mode": "software_only",
                "reason": "MQTT broker not configured or paho-mqtt not installed.",
                "payload": payload,
            }

        host = self.broker_url.replace("mqtt://", "").split(":")[0]
        port = 1883
        if ":" in self.broker_url.replace("mqtt://", ""):
            try:
                port = int(self.broker_url.replace("mqtt://", "").split(":")[1].split("/")[0])
            except ValueError:
                port = 1883

        client = mqtt.Client()
        client.connect(host, port, keepalive=30)
        info = client.publish(self.topic, json.dumps(payload), qos=1)
        info.wait_for_publish(timeout=3.0)
        client.disconnect()
        return {"published": True, "topic": self.topic, "payload": payload}
