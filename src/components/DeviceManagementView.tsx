import { useEffect, useState } from 'react';
import { Cpu, Send, WifiOff, Save } from 'lucide-react';
import { SOUND_CATEGORIES, getCategoryLabel } from '../shared/alertEngine';
import type {
  AppSettings,
  DeviceStatus,
  MqttAlertPayload,
  SoundCategoryId,
} from '../shared/types';

interface DeviceManagementViewProps {
  device: DeviceStatus | null;
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onSendDeviceAlert: (
    sound: Exclude<SoundCategoryId, 'unknown'>
  ) => Promise<{ payload: MqttAlertPayload; transport: string }>;
}

const WEARABLE_RENDER = '/src/assets/images/soundhalo_wearable_node_1798127743181.jpg';

export function DeviceManagementView({
  device,
  settings,
  onSaveSettings,
  onSendDeviceAlert,
}: DeviceManagementViewProps) {
  const [deviceId, setDeviceId] = useState(settings.deviceId);
  const [mqttUrl, setMqttUrl] = useState(settings.mqttBrokerUrl);
  const [saving, setSaving] = useState(false);
  const [testSound, setTestSound] = useState<Exclude<SoundCategoryId, 'unknown'>>('fire_alarm');
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);
  const [lastPayload, setLastPayload] = useState<MqttAlertPayload | null>(
    device?.lastAlertPayload ?? null
  );

  useEffect(() => {
    setDeviceId(settings.deviceId);
    setMqttUrl(settings.mqttBrokerUrl);
  }, [settings]);

  useEffect(() => {
    if (device?.lastAlertPayload) {
      setLastPayload(device.lastAlertPayload);
    }
  }, [device?.lastAlertPayload]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        deviceId: deviceId.trim() || 'soundhalo-pi-001',
        mqttBrokerUrl: mqttUrl.trim(),
      });
      setDispatchNotice('Device configuration saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleDispatch = async () => {
    setDispatchNotice(null);
    const res = await onSendDeviceAlert(testSound);
    setLastPayload(res.payload);
    setDispatchNotice(
      res.transport === 'mqtt_outbox'
        ? 'MQTT payload queued in SQLite outbox (awaiting Raspberry Pi subscriber).'
        : 'Hardware not connected. MQTT payload logged in software-only mode for inspection.'
    );
  };

  const examplePayload: MqttAlertPayload = lastPayload ?? {
    device_id: device?.deviceId || 'soundhalo-pi-001',
    sound: 'fire_alarm',
    priority: 'critical',
    confidence: 0.96,
    visual_alert: 'red_flash',
    haptic_pattern: 'urgent_pulses',
    timestamp: new Date().toISOString(),
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Device Management
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Hardware integration hub for Raspberry Pi wearable alerts via MQTT and GPIO adapters.
        </p>
      </div>

      {/* Hardware Hero Banner (honest disconnected state) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] items-stretch">
        <div className="lg:col-span-5 relative min-h-[220px] bg-slate-900">
          <img
            src={WEARABLE_RENDER}
            alt="SoundHalo wearable halo ring and Raspberry Pi sensor node concept"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white">
            <p className="text-xs opacity-80">Wearable reference hardware</p>
            <p className="font-display text-sm font-semibold">
              SoundHalo Halo Ring · Raspberry Pi Node
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800/70 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <WifiOff className="h-4 w-4" aria-hidden="true" />
                <span className="text-xs font-semibold">
                  {device?.connected ? 'Connected' : 'Not connected (software-only mode)'}
                </span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white font-mono">
                {device?.deviceId ?? 'soundhalo-pi-001'}
              </h3>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              v{device?.firmwareVersion ?? '1.0.0'}
            </span>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300">
            {device?.note ??
              'No physical Raspberry Pi node is attached in this environment. SoundHalo remains fully usable via visual screen alerts and compatible device vibration.'}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Last seen</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-white">
                {device?.lastSeen ?? 'Never'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Network</p>
              <p className="mt-1 font-medium capitalize text-slate-900 dark:text-white">
                {device?.networkStatus ?? 'Offline'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">LED ring</p>
              <p className="mt-1 font-medium capitalize text-slate-900 dark:text-white">
                {device?.ledStatus ?? 'Unavailable'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Vibration motor</p>
              <p className="mt-1 font-medium capitalize text-slate-900 dark:text-white">
                {device?.motorStatus ?? 'Unavailable'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* MQTT Config & Payload Test */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Cpu className="h-4.5 w-4.5 text-cyan-500" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              MQTT & Raspberry Pi connection
            </h3>
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Device identifier
              </span>
              <input
                type="text"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder="soundhalo-pi-001"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-white"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                MQTT broker URL (optional)
              </span>
              <input
                type="text"
                value={mqttUrl}
                onChange={(e) => setMqttUrl(e.target.value)}
                placeholder="mqtt://192.168.1.50:1883"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-white"
              />
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save device config'}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800/70 space-y-3">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Queue a test MQTT alert payload
            </p>
            <div className="flex flex-wrap gap-2.5">
              <select
                value={testSound}
                onChange={(e) =>
                  setTestSound(e.target.value as Exclude<SoundCategoryId, 'unknown'>)
                }
                aria-label="Select test alert sound"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                {SOUND_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {getCategoryLabel(cat)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleDispatch}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Queue alert payload
              </button>
            </div>
            {dispatchNotice && (
              <p className="text-xs text-cyan-700 dark:text-cyan-400">{dispatchNotice}</p>
            )}
          </div>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lastPayload ? 'Last MQTT alert payload' : 'MQTT event payload schema'}
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {device?.queuedPayloadsCount ?? 0} logged
            </span>
          </div>

          <pre className="rounded-lg bg-slate-950 border border-slate-800 p-4 text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
            {JSON.stringify(examplePayload, null, 2)}
          </pre>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            GPIO driver and MQTT publisher modules are included in{' '}
            <code className="font-mono text-slate-700 dark:text-slate-300">
              python_service/raspberry_pi_adapter.py
            </code>{' '}
            and{' '}
            <code className="font-mono text-slate-700 dark:text-slate-300">
              python_service/mqtt_publisher.py
            </code>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
