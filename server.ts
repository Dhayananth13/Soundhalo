import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  acknowledgeEvent,
  clearAllEvents,
  getAlertConfigs,
  getDb,
  getEventById,
  getEventCounts,
  getSettings,
  insertEvent,
  listEvents,
  saveAlertConfigs,
  saveSettings,
  updateEventFeedback,
} from './server/db';
import { classifyAudioClip, getInferenceStatus } from './server/classifier';
import { dispatchDeviceAlert, getDeviceStatus } from './server/deviceAdapter';
import {
  ENVIRONMENT_PROFILES,
  HAPTIC_PATTERNS,
  SOUND_CATEGORIES,
  applyEnvironmentProfile,
  buildMqttPayload,
  classifyLoudness,
  computeFeedbackStats,
  evaluateAlertDecision,
  getCategoryLabel,
  getEffectiveHapticPattern,
} from './src/shared/alertEngine';
import type {
  AlertConfig,
  AlertPriority,
  AppSettings,
  DetectionPipelineStatus,
  LoudnessLevel,
  MinLoudnessGate,
  SoundCategoryId,
  SoundEvent,
  SystemStatusResponse,
  UserFeedbackType,
} from './src/shared/types';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Initialize SQLite immediately on boot
getDb();

const app = express();
app.set('trust proxy', 1);

// Strict origin-checked CORS (never wildcard '*' on mutation routes)
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
);
if (process.env.APP_URL) {
  allowedOrigins.add(process.env.APP_URL.trim());
}

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin) {
    let isAllowed = allowedOrigins.has(origin);
    if (!isAllowed && host) {
      try {
        const originUrl = new URL(origin);
        if (originUrl.host === String(host).split(',')[0].trim()) {
          isAllowed = true;
        }
      } catch {
        isAllowed = false;
      }
    }
    if (isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use(express.json({ limit: '8mb' }));

// Detection pipeline state (server-authoritative)
const detectionState: DetectionPipelineStatus = {
  listening: false,
  paused: false,
  startedAt: null,
  processedChunks: 0,
  lastError: null,
  lastLatencyMs: null,
};

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/events' });

function broadcast(type: string, payload: unknown): void {
  const message = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

wss.on('connection', async (socket) => {
  try {
    const settings = getSettings();
    const inference = await getInferenceStatus(settings);
    const device = getDeviceStatus(settings);
    const initPayload: SystemStatusResponse = {
      healthy: true,
      timestamp: new Date().toISOString(),
      database: 'connected',
      wsClients: wss.clients.size,
      detection: detectionState,
      inference,
      device,
      counts: getEventCounts(),
    };
    socket.send(JSON.stringify({ type: 'init', payload: initPayload }));
  } catch {
    // Ignore send errors on closing sockets
  }
});

// Helper: validate & process a detected or simulated event through Alert Intelligence
function processSoundEvent(params: {
  category: SoundCategoryId;
  rawLabel: string;
  confidence: number;
  source: 'ai_gemini' | 'ai_yamnet' | 'demo';
  modelName: string;
  explanation: string;
  loudnessDb?: number | null;
  loudnessLevel?: LoudnessLevel | null;
  durationMs?: number | null;
  latencyMs?: number | null;
  bypassDuplicateSuppression?: boolean;
  bypassLoudnessGate?: boolean;
}): { event: SoundEvent; mqttDispatched: boolean } {
  const configs = getAlertConfigs();
  const settings = getSettings();
  const config = configs.find((c) => c.category === params.category);
  const recentEvents = listEvents({ sort: 'newest', limit: 25 });
  const nowDate = new Date();

  const resolvedLoudnessLevel =
    params.loudnessLevel ??
    (typeof params.loudnessDb === 'number' && Number.isFinite(params.loudnessDb)
      ? classifyLoudness(params.loudnessDb)
      : null);

  const decision = evaluateAlertDecision({
    category: params.category,
    confidence: params.confidence,
    source: params.source,
    config,
    settings,
    recentEvents,
    loudnessLevel: resolvedLoudnessLevel,
    nowDate,
    bypassDuplicateSuppression: params.bypassDuplicateSuppression,
    bypassLoudnessGate: params.bypassLoudnessGate,
  });

  const configuredHaptic = config?.hapticPattern ?? 'single_soft';
  const effectiveHaptic = getEffectiveHapticPattern(
    configuredHaptic,
    settings.hapticMode,
    Boolean(config?.isEmergency)
  );

  const saved = insertEvent({
    category: params.category,
    rawLabel: params.rawLabel,
    confidence: Math.max(0, Math.min(1, params.confidence)),
    priority: decision.priority,
    source: params.source,
    modelName: params.modelName,
    explanation: params.explanation,
    recommendedAction:
      config?.suggestedAction ??
      'Sound was uncertain. Glance around if needed, or adjust sensitivity in Alert Intelligence.',
    visualAlert: config?.visualAlert ?? 'cyan_soft',
    ledColor: config?.ledColor ?? '#22D3EE',
    hapticPattern: effectiveHaptic,
    hapticLabel:
      HAPTIC_PATTERNS[effectiveHaptic]?.label ?? 'Single soft pulse',
    alertStatus: decision.alertStatus,
    suppressionReason: decision.suppressionReason,
    acknowledged: !decision.shouldAlert,
    acknowledgedAt: !decision.shouldAlert ? nowDate.toISOString() : null,
    timestamp: nowDate.toISOString(),
    loudnessDb:
      typeof params.loudnessDb === 'number' && Number.isFinite(params.loudnessDb)
        ? Number(params.loudnessDb.toFixed(1))
        : null,
    loudnessLevel: resolvedLoudnessLevel,
    durationMs:
      typeof params.durationMs === 'number' && Number.isFinite(params.durationMs)
        ? Math.max(0, Math.round(params.durationMs))
        : null,
    latencyMs:
      typeof params.latencyMs === 'number' && Number.isFinite(params.latencyMs)
        ? Math.max(0, Math.round(params.latencyMs))
        : null,
    userFeedback: null,
    correctedCategory: null,
    feedbackAt: null,
  });

  let mqttDispatched = false;
  if (decision.shouldAlert) {
    const payload = buildMqttPayload(saved, settings.deviceId);
    const dispatchResult = dispatchDeviceAlert(payload, settings);
    mqttDispatched = dispatchResult.accepted;
    broadcast('device:updated', dispatchResult.device);
  }

  broadcast('event:created', { event: saved, counts: getEventCounts() });
  return { event: saved, mqttDispatched };
}

// --- REST API ENDPOINTS ---

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'soundhalo-backend',
    database: 'sqlite',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/status', async (_req, res) => {
  try {
    const settings = getSettings();
    const [inference, device] = await Promise.all([
      getInferenceStatus(settings),
      Promise.resolve(getDeviceStatus(settings)),
    ]);

    const status: SystemStatusResponse = {
      healthy: true,
      timestamp: new Date().toISOString(),
      database: 'connected',
      wsClients: wss.clients.size,
      detection: detectionState,
      inference,
      device,
      counts: getEventCounts(),
    };
    res.json(status);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to read system status',
    });
  }
});

app.post('/api/detection/start', (req, res) => {
  const paused = Boolean(req.body?.paused);
  detectionState.listening = !paused;
  detectionState.paused = paused;
  detectionState.startedAt = paused ? detectionState.startedAt : new Date().toISOString();
  detectionState.lastError = null;
  broadcast('detection:updated', detectionState);
  res.json(detectionState);
});

app.post('/api/detection/stop', (_req, res) => {
  detectionState.listening = false;
  detectionState.paused = false;
  detectionState.startedAt = null;
  broadcast('detection:updated', detectionState);
  res.json(detectionState);
});

app.get('/api/detection/status', (_req, res) => {
  res.json(detectionState);
});

// Real audio classification endpoint (no raw audio stored!)
app.post('/api/audio/classify', async (req, res) => {
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
  const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'audio/webm';

  if (!audioBase64) {
    res.status(400).json({ error: 'Missing audioBase64 clip payload.' });
    return;
  }
  if (!mimeType.toLowerCase().startsWith('audio/')) {
    res.status(400).json({ error: 'Unsupported MIME type. Only audio/* clips are accepted.' });
    return;
  }
  // Rough 6MB raw limit (~8MB base64)
  if (audioBase64.length > 8 * 1024 * 1024) {
    res.status(413).json({ error: 'Audio clip exceeds maximum allowed size (6 MB).' });
    return;
  }

  try {
    const settings = getSettings();
    const result = await classifyAudioClip({ audioBase64, mimeType, settings });
    detectionState.processedChunks += 1;
    detectionState.lastError = null;
    detectionState.lastLatencyMs = result.latencyMs;

    const loudnessDb =
      typeof req.body?.loudnessDb === 'number' && Number.isFinite(req.body.loudnessDb)
        ? Math.max(-100, Math.min(0, req.body.loudnessDb))
        : null;
    const durationMs =
      typeof req.body?.durationMs === 'number' && Number.isFinite(req.body.durationMs)
        ? Math.max(0, Math.min(120000, req.body.durationMs))
        : null;

    // Only log events when a real SoundHalo category is matched or when explicitly uploaded
    const recordUnknown = Boolean(req.body?.recordUnknown);
    let createdEvent: SoundEvent | null = null;
    if (result.category !== 'unknown' || recordUnknown) {
      const processed = processSoundEvent({
        category: result.category,
        rawLabel: result.rawLabel,
        confidence: result.confidence,
        source: result.source,
        modelName: result.modelName,
        explanation: result.explanation,
        loudnessDb,
        durationMs,
        latencyMs: result.latencyMs,
      });
      createdEvent = processed.event;
    }

    broadcast('detection:updated', detectionState);
    res.json({
      classification: result,
      event: createdEvent,
      counts: getEventCounts(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Audio classification failed.';
    detectionState.lastError = message;
    broadcast('detection:updated', detectionState);
    res.status(503).json({ error: message });
  }
});

// Clearly labeled DEMO simulation endpoint (NEVER labeled as real AI!)
app.post('/api/demo/trigger', (req, res) => {
  const category = String(req.body?.category || '') as SoundCategoryId;
  if (!(SOUND_CATEGORIES as string[]).includes(category)) {
    res.status(400).json({ error: 'Invalid sound category for demo trigger.' });
    return;
  }

  const demoConfidenceMap: Record<Exclude<SoundCategoryId, 'unknown'>, number> = {
    doorbell: 0.92,
    vehicle_horn: 0.86,
    fire_alarm: 0.96,
    baby_crying: 0.88,
    glass_breaking: 0.83,
  };
  const demoLoudnessMap: Record<Exclude<SoundCategoryId, 'unknown'>, { db: number; ms: number }> = {
    doorbell: { db: -24.5, ms: 1800 },
    vehicle_horn: { db: -14.2, ms: 1100 },
    fire_alarm: { db: -10.8, ms: 3400 },
    baby_crying: { db: -26.0, ms: 4200 },
    glass_breaking: { db: -15.6, ms: 900 },
  };

  const label = getCategoryLabel(category);
  const rawConf =
    typeof req.body?.confidence === 'number' && Number.isFinite(req.body.confidence)
      ? Math.max(0.1, Math.min(0.99, req.body.confidence))
      : demoConfidenceMap[category as Exclude<SoundCategoryId, 'unknown'>];
  const acoustic = demoLoudnessMap[category as Exclude<SoundCategoryId, 'unknown'>];

  const { event, mqttDispatched } = processSoundEvent({
    category,
    rawLabel: `${label} (simulated demo trigger)`,
    confidence: rawConf,
    source: 'demo',
    modelName: 'demo-simulator',
    explanation: `Manually triggered ${label.toLowerCase()} demonstration event to preview visual alerts, haptic cadence, and prioritisation rules.`,
    loudnessDb: acoustic.db,
    durationMs: acoustic.ms,
    latencyMs: null, // Never fabricate AI latency for demo events
    bypassDuplicateSuppression: Boolean(req.body?.bypassDuplicate ?? false),
    bypassLoudnessGate: Boolean(req.body?.bypassLoudness ?? true),
  });

  res.status(201).json({ event, mqttDispatched, counts: getEventCounts() });
});

app.get('/api/events', (req, res) => {
  try {
    const events = listEvents({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      priority: typeof req.query.priority === 'string' ? req.query.priority : undefined,
      date: typeof req.query.date === 'string' ? req.query.date : undefined,
      sort: req.query.sort === 'oldest' ? 'oldest' : 'newest',
      limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : 200,
    });
    res.json({ events, counts: getEventCounts() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list events.' });
  }
});

app.get('/api/events/:event_id', (req, res) => {
  const event = getEventById(req.params.event_id);
  if (!event) {
    res.status(404).json({ error: 'Sound event not found.' });
    return;
  }
  res.json(event);
});

app.patch('/api/events/:event_id/acknowledge', (req, res) => {
  const acknowledged = req.body?.acknowledged !== false;
  const updated = acknowledgeEvent(req.params.event_id, acknowledged);
  if (!updated) {
    res.status(404).json({ error: 'Sound event not found.' });
    return;
  }
  broadcast('event:updated', { event: updated, counts: getEventCounts() });
  res.json({ event: updated, counts: getEventCounts() });
});

app.patch('/api/events/:event_id/feedback', (req, res) => {
  const feedback = String(req.body?.feedback || '') as UserFeedbackType;
  const validFeedback: UserFeedbackType[] = ['confirmed', 'false_alarm', 'relabelled'];
  if (!validFeedback.includes(feedback)) {
    res.status(400).json({ error: 'Invalid feedback value.' });
    return;
  }

  let correctedCategory: SoundCategoryId | null = null;
  if (feedback === 'relabelled') {
    const rawCat = String(req.body?.correctedCategory || '') as SoundCategoryId;
    if (!(SOUND_CATEGORIES as string[]).includes(rawCat) && rawCat !== 'unknown') {
      res.status(400).json({ error: 'Invalid correctedCategory for relabelling.' });
      return;
    }
    correctedCategory = rawCat;
  }

  const updated = updateEventFeedback(req.params.event_id, feedback, correctedCategory);
  if (!updated) {
    res.status(404).json({ error: 'Sound event not found.' });
    return;
  }
  const feedbackStats = computeFeedbackStats(listEvents({ limit: 500 }));
  broadcast('event:updated', { event: updated, counts: getEventCounts(), feedbackStats });
  res.json({ event: updated, counts: getEventCounts(), feedbackStats });
});

app.post('/api/profiles/apply', async (req, res) => {
  const profileId = String(req.body?.profileId || '');
  const profile = ENVIRONMENT_PROFILES.find((p) => p.id === profileId);
  if (!profile) {
    res.status(400).json({ error: 'Unknown environment profile.' });
    return;
  }
  const currentSettings = getSettings();
  const currentConfigs = getAlertConfigs();
  const { settings: nextSettings, configs: nextConfigs } = applyEnvironmentProfile(
    profile,
    currentSettings,
    currentConfigs
  );
  const savedSettings = saveSettings(nextSettings);
  const savedConfigs = saveAlertConfigs(nextConfigs);
  const inference = await getInferenceStatus(savedSettings);
  const device = getDeviceStatus(savedSettings);
  broadcast('config:updated', { configs: savedConfigs });
  broadcast('settings:updated', { settings: savedSettings, inference, device });
  res.json({ settings: savedSettings, configs: savedConfigs, inference, device });
});

app.delete('/api/events', (_req, res) => {
  const deleted = clearAllEvents();
  broadcast('events:cleared', { deleted, counts: getEventCounts() });
  res.json({ deleted, counts: getEventCounts() });
});

app.get('/api/alerts/config', (_req, res) => {
  res.json({ configs: getAlertConfigs() });
});

app.put('/api/alerts/config', (req, res) => {
  const incoming = Array.isArray(req.body?.configs) ? req.body.configs : null;
  if (!incoming || incoming.length === 0) {
    res.status(400).json({ error: 'Expected non-empty configs array.' });
    return;
  }

  const validPriorities: AlertPriority[] = ['critical', 'high', 'medium', 'low'];
  const sanitized: AlertConfig[] = [];
  for (const raw of incoming) {
    if (!SOUND_CATEGORIES.includes(raw.category)) {
      res.status(400).json({ error: `Invalid category: ${String(raw.category)}` });
      return;
    }
    const minConf = Math.max(0.3, Math.min(0.99, Number(raw.minConfidence ?? 0.6)));
    const priority = validPriorities.includes(raw.priority) ? raw.priority : 'medium';
    const isEmergency = raw.category === 'fire_alarm';
    sanitized.push({
      category: raw.category,
      label: String(raw.label || getCategoryLabel(raw.category)),
      description: String(raw.description || ''),
      enabled: isEmergency ? Boolean(raw.enabled ?? true) : Boolean(raw.enabled),
      priority: isEmergency ? 'critical' : priority,
      minConfidence: minConf,
      ledColor: /^#[0-9a-fA-F]{6}$/.test(String(raw.ledColor)) ? String(raw.ledColor) : '#22D3EE',
      ledColorName: String(raw.ledColorName || 'Custom'),
      visualAlert: raw.visualAlert || 'cyan_soft',
      hapticPattern: raw.hapticPattern in HAPTIC_PATTERNS ? raw.hapticPattern : 'two_short',
      hapticLabel:
        HAPTIC_PATTERNS[raw.hapticPattern as keyof typeof HAPTIC_PATTERNS]?.label ??
        'Two short vibrations',
      suggestedAction: String(raw.suggestedAction || ''),
      duplicateSuppressionMs: Math.max(
        1000,
        Math.min(120000, Number(raw.duplicateSuppressionMs ?? 10000))
      ),
      isEmergency,
    });
  }

  const saved = saveAlertConfigs(sanitized);
  broadcast('config:updated', { configs: saved });
  res.json({ configs: saved });
});

app.get('/api/settings', (_req, res) => {
  res.json({ settings: getSettings() });
});

app.put('/api/settings', async (req, res) => {
  const current = getSettings();
  const patch = req.body?.settings ?? req.body;
  if (!patch || typeof patch !== 'object') {
    res.status(400).json({ error: 'Invalid settings payload.' });
    return;
  }

  const validProfiles = ['home', 'commute', 'work', 'sleep'];
  const validLoudness: MinLoudnessGate[] = ['any', 'soft', 'moderate', 'loud'];

  const next: AppSettings = {
    ...current,
    theme: patch.theme === 'light' ? 'light' : patch.theme === 'dark' ? 'dark' : current.theme,
    userName:
      typeof patch.userName === 'string' && patch.userName.trim()
        ? patch.userName.trim().slice(0, 60)
        : current.userName,
    activeProfile: validProfiles.includes(patch.activeProfile)
      ? patch.activeProfile
      : current.activeProfile,
    hapticMode:
      patch.hapticMode === 'simple' || patch.hapticMode === 'tacton'
        ? patch.hapticMode
        : current.hapticMode,
    hapticIntensity: Math.max(
      0,
      Math.min(100, Number(patch.hapticIntensity ?? current.hapticIntensity))
    ),
    globalMinConfidence: Math.max(
      0.3,
      Math.min(0.95, Number(patch.globalMinConfidence ?? current.globalMinConfidence))
    ),
    minLoudnessLevel: validLoudness.includes(patch.minLoudnessLevel)
      ? patch.minLoudnessLevel
      : current.minLoudnessLevel,
    quietHours: {
      enabled: Boolean(patch.quietHours?.enabled ?? current.quietHours.enabled),
      start:
        typeof patch.quietHours?.start === 'string' && /^\d{2}:\d{2}$/.test(patch.quietHours.start)
          ? patch.quietHours.start
          : current.quietHours.start,
      end:
        typeof patch.quietHours?.end === 'string' && /^\d{2}:\d{2}$/.test(patch.quietHours.end)
          ? patch.quietHours.end
          : current.quietHours.end,
    },
    visualFlashing: Boolean(patch.visualFlashing ?? current.visualFlashing),
    reducedMotionAlerts: Boolean(patch.reducedMotionAlerts ?? current.reducedMotionAlerts),
    highContrast: Boolean(patch.highContrast ?? current.highContrast),
    browserNotifications: Boolean(patch.browserNotifications ?? current.browserNotifications),
    localProcessingOnly: Boolean(patch.localProcessingOnly ?? current.localProcessingOnly),
    storeRawAudio: false, // Enforced privacy default: never store raw audio recordings
    mqttBrokerUrl:
      typeof patch.mqttBrokerUrl === 'string'
        ? patch.mqttBrokerUrl.trim().slice(0, 200)
        : current.mqttBrokerUrl,
    deviceId:
      typeof patch.deviceId === 'string' && patch.deviceId.trim()
        ? patch.deviceId.trim().slice(0, 80)
        : current.deviceId,
    pythonInferenceUrl:
      typeof patch.pythonInferenceUrl === 'string'
        ? patch.pythonInferenceUrl.trim().slice(0, 200)
        : current.pythonInferenceUrl,
    preferredInferenceBackend: ['auto', 'python_yamnet', 'gemini_audio'].includes(
      patch.preferredInferenceBackend
    )
      ? patch.preferredInferenceBackend
      : current.preferredInferenceBackend,
  };

  const saved = saveSettings(next);
  const inference = await getInferenceStatus(saved);
  const device = getDeviceStatus(saved);
  broadcast('settings:updated', { settings: saved, inference, device });
  res.json({ settings: saved, inference, device });
});

app.get('/api/device/status', (_req, res) => {
  res.json(getDeviceStatus(getSettings()));
});

app.post('/api/device/alert', (req, res) => {
  const category = String(req.body?.sound || 'doorbell') as SoundCategoryId;
  const configs = getAlertConfigs();
  const cfg = configs.find((c) => c.category === category);
  const settings = getSettings();

  const payload = buildMqttPayload(
    {
      category: SOUND_CATEGORIES.includes(category as Exclude<SoundCategoryId, 'unknown'>)
        ? category
        : 'doorbell',
      priority: cfg?.priority ?? 'medium',
      confidence:
        typeof req.body?.confidence === 'number'
          ? Math.max(0, Math.min(1, req.body.confidence))
          : 0.9,
      visualAlert: cfg?.visualAlert ?? 'blue_pulse',
      hapticPattern: cfg?.hapticPattern ?? 'two_short',
      timestamp: new Date().toISOString(),
    },
    settings.deviceId
  );

  const result = dispatchDeviceAlert(payload, settings);
  broadcast('device:updated', result.device);
  res.status(201).json({ ...result, payload });
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function start(): Promise<void> {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SoundHalo server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start SoundHalo server:', err);
  process.exit(1);
});
