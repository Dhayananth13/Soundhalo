import type {
  AlertConfig,
  AppSettings,
  DetectionPipelineStatus,
  DeviceStatus,
  InferenceEngineStatus,
  MqttAlertPayload,
  SoundCategoryId,
  SoundEvent,
  SystemStatusResponse,
} from '../shared/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // Keep default HTTP message
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export const api = {
  getStatus: () => request<SystemStatusResponse>('/api/status'),

  startDetection: (paused = false) =>
    request<DetectionPipelineStatus>('/api/detection/start', {
      method: 'POST',
      body: JSON.stringify({ paused }),
    }),

  stopDetection: () =>
    request<DetectionPipelineStatus>('/api/detection/stop', {
      method: 'POST',
    }),

  classifyAudio: (
    audioBase64: string,
    mimeType: string,
    recordUnknown = false,
    acoustic?: { loudnessDb?: number | null; durationMs?: number | null }
  ) =>
    request<{
      classification: {
        category: SoundCategoryId;
        rawLabel: string;
        confidence: number;
        explanation: string;
        source: 'ai_gemini' | 'ai_yamnet';
        modelName: string;
        latencyMs: number;
        topCandidates: Array<{ label: string; confidence: number }>;
      };
      event: SoundEvent | null;
      counts: SystemStatusResponse['counts'];
    }>('/api/audio/classify', {
      method: 'POST',
      body: JSON.stringify({
        audioBase64,
        mimeType,
        recordUnknown,
        loudnessDb: acoustic?.loudnessDb ?? null,
        durationMs: acoustic?.durationMs ?? null,
      }),
    }),

  triggerDemo: (category: Exclude<SoundCategoryId, 'unknown'>, bypassDuplicate = true) =>
    request<{
      event: SoundEvent;
      mqttDispatched: boolean;
      counts: SystemStatusResponse['counts'];
    }>('/api/demo/trigger', {
      method: 'POST',
      body: JSON.stringify({ category, bypassDuplicate }),
    }),

  listEvents: (params?: {
    search?: string;
    category?: string;
    priority?: string;
    date?: string;
    sort?: 'newest' | 'oldest';
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.category && params.category !== 'all') query.set('category', params.category);
    if (params?.priority && params.priority !== 'all') query.set('priority', params.priority);
    if (params?.date) query.set('date', params.date);
    if (params?.sort) query.set('sort', params.sort);
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request<{ events: SoundEvent[]; counts: SystemStatusResponse['counts'] }>(
      `/api/events${qs ? `?${qs}` : ''}`
    );
  },

  acknowledgeEvent: (id: string, acknowledged = true) =>
    request<{ event: SoundEvent; counts: SystemStatusResponse['counts'] }>(
      `/api/events/${encodeURIComponent(id)}/acknowledge`,
      {
        method: 'PATCH',
        body: JSON.stringify({ acknowledged }),
      }
    ),

  submitFeedback: (
    id: string,
    feedback: 'confirmed' | 'false_alarm' | 'relabelled',
    correctedCategory?: SoundCategoryId
  ) =>
    request<{ event: SoundEvent; counts: SystemStatusResponse['counts'] }>(
      `/api/events/${encodeURIComponent(id)}/feedback`,
      {
        method: 'PATCH',
        body: JSON.stringify({ feedback, correctedCategory }),
      }
    ),

  applyProfile: (profileId: AppSettings['activeProfile']) =>
    request<{
      settings: AppSettings;
      configs: AlertConfig[];
      inference: InferenceEngineStatus;
      device: DeviceStatus;
    }>('/api/profiles/apply', {
      method: 'POST',
      body: JSON.stringify({ profileId }),
    }),

  clearEvents: () =>
    request<{ deleted: number; counts: SystemStatusResponse['counts'] }>('/api/events', {
      method: 'DELETE',
    }),

  getAlertConfigs: () => request<{ configs: AlertConfig[] }>('/api/alerts/config'),

  saveAlertConfigs: (configs: AlertConfig[]) =>
    request<{ configs: AlertConfig[] }>('/api/alerts/config', {
      method: 'PUT',
      body: JSON.stringify({ configs }),
    }),

  getSettings: () => request<{ settings: AppSettings }>('/api/settings'),

  saveSettings: (settings: AppSettings) =>
    request<{
      settings: AppSettings;
      inference: InferenceEngineStatus;
      device: DeviceStatus;
    }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }),

  getDeviceStatus: () => request<DeviceStatus>('/api/device/status'),

  sendDeviceAlert: (sound: Exclude<SoundCategoryId, 'unknown'>, confidence = 0.9) =>
    request<{
      accepted: boolean;
      transport: 'mqtt_outbox' | 'software_only';
      device: DeviceStatus;
      payload: MqttAlertPayload;
    }>('/api/device/alert', {
      method: 'POST',
      body: JSON.stringify({ sound, confidence }),
    }),
};
