import type { AppSettings, DeviceStatus, MqttAlertPayload } from '../src/shared/types';
import { getLastMqttPayload, queueMqttPayload } from './db';

/**
 * Software-side hardware adapter mirroring /python_service/raspberry_pi_adapter.py.
 * Honestly reports disconnected state when no physical Raspberry Pi or MQTT bridge is attached.
 */
export function getDeviceStatus(settings: AppSettings): DeviceStatus {
  const mqttConfigured = Boolean(
    settings.mqttBrokerUrl?.trim() || process.env.MQTT_BROKER_URL?.trim()
  );
  const effectiveBroker =
    settings.mqttBrokerUrl?.trim() || process.env.MQTT_BROKER_URL?.trim() || '';
  const { payload: lastPayload, count } = getLastMqttPayload();

  return {
    deviceId: settings.deviceId || process.env.SOUNDHALO_DEVICE_ID || 'soundhalo-pi-001',
    connected: false,
    connectionMode: mqttConfigured ? 'mqtt_configured' : 'disconnected',
    lastSeen: null,
    firmwareVersion: '1.0.0-adapter',
    networkStatus: mqttConfigured ? 'unreachable' : 'offline',
    ledStatus: 'unavailable',
    motorStatus: 'unavailable',
    mqttBrokerConfigured: mqttConfigured,
    mqttBrokerUrl: effectiveBroker,
    lastAlertPayload: lastPayload,
    queuedPayloadsCount: count,
    note: mqttConfigured
      ? 'MQTT broker URL is configured, but no Raspberry Pi node heartbeat has been received yet. Payloads are logged to the outbox queue for inspection.'
      : 'No Raspberry Pi wearable hub is currently connected. SoundHalo runs in software-only mode with live visual and browser-vibration previews.',
  };
}

export function dispatchDeviceAlert(
  payload: MqttAlertPayload,
  settings: AppSettings
): { accepted: boolean; transport: 'mqtt_outbox' | 'software_only'; device: DeviceStatus } {
  const mqttConfigured = Boolean(
    settings.mqttBrokerUrl?.trim() || process.env.MQTT_BROKER_URL?.trim()
  );

  // Store in SQLite outbox so users can inspect every MQTT-compatible alert payload sent
  queueMqttPayload(payload, mqttConfigured ? 'queued' : 'skipped_disconnected');

  return {
    accepted: true,
    transport: mqttConfigured ? 'mqtt_outbox' : 'software_only',
    device: getDeviceStatus(settings),
  };
}
