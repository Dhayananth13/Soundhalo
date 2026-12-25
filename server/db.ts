import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import {
  DEFAULT_ALERT_CONFIGS,
  DEFAULT_SETTINGS,
} from '../src/shared/alertEngine';
import type {
  AlertConfig,
  AlertPriority,
  AlertStatus,
  AppSettings,
  EventSource,
  HapticPatternId,
  LoudnessLevel,
  MqttAlertPayload,
  SoundCategoryId,
  SoundEvent,
  UserFeedbackType,
  VisualAlertId,
} from '../src/shared/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'soundhalo.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  seedDefaultsIfEmpty(db);
  dbInstance = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      raw_label TEXT NOT NULL,
      confidence REAL NOT NULL,
      priority TEXT NOT NULL,
      source TEXT NOT NULL,
      model_name TEXT NOT NULL,
      explanation TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      visual_alert TEXT NOT NULL,
      led_color TEXT NOT NULL,
      haptic_pattern TEXT NOT NULL,
      haptic_label TEXT NOT NULL,
      alert_status TEXT NOT NULL,
      suppression_reason TEXT,
      acknowledged INTEGER NOT NULL DEFAULT 0,
      acknowledged_at TEXT,
      timestamp TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events (timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_events_category ON events (category);
    CREATE INDEX IF NOT EXISTS idx_events_priority ON events (priority);

    CREATE TABLE IF NOT EXISTS alert_configs (
      category TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mqtt_outbox (
      id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Safe idempotent migrations for SoundWatch-inspired columns
  const cols = db.prepare('PRAGMA table_info(events)').all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  const additions: Array<[string, string]> = [
    ['loudness_db', 'REAL'],
    ['loudness_level', 'TEXT'],
    ['duration_ms', 'REAL'],
    ['latency_ms', 'REAL'],
    ['user_feedback', 'TEXT'],
    ['corrected_category', 'TEXT'],
    ['feedback_at', 'TEXT'],
  ];
  for (const [name, type] of additions) {
    if (!colNames.has(name)) {
      db.exec(`ALTER TABLE events ADD COLUMN ${name} ${type};`);
    }
  }
}

function seedDefaultsIfEmpty(db: DatabaseSync): void {
  const now = new Date();

  const existingConfigs = db.prepare('SELECT COUNT(*) AS count FROM alert_configs').get() as {
    count: number;
  };
  if (existingConfigs.count === 0) {
    const insertCfg = db.prepare(
      'INSERT INTO alert_configs (category, config_json, updated_at) VALUES (?, ?, ?)'
    );
    const ts = now.toISOString();
    for (const cfg of DEFAULT_ALERT_CONFIGS) {
      insertCfg.run(cfg.category, JSON.stringify(cfg), ts);
    }
  }

  const existingSettings = db
    .prepare('SELECT COUNT(*) AS count FROM settings WHERE key = ?')
    .get('app_settings') as { count: number };
  if (existingSettings.count === 0) {
    const envMerged: AppSettings = {
      ...DEFAULT_SETTINGS,
      mqttBrokerUrl: process.env.MQTT_BROKER_URL || '',
      deviceId: process.env.SOUNDHALO_DEVICE_ID || DEFAULT_SETTINGS.deviceId,
      pythonInferenceUrl: process.env.PYTHON_INFERENCE_URL || '',
    };
    db.prepare(
      'INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)'
    ).run('app_settings', JSON.stringify(envMerged), now.toISOString());
  }

  // Seed clearly labeled DEMO events once on fresh DB so charts & history are immediately explorable.
  const seededFlag = db
    .prepare('SELECT COUNT(*) AS count FROM settings WHERE key = ?')
    .get('demo_seeded') as { count: number };
  if (seededFlag.count === 0) {
    const baseMs = now.getTime();
    const hoursAgo = (h: number, m = 0) =>
      new Date(baseMs - (h * 60 + m) * 60 * 1000).toISOString();

    const demoSeed: Omit<SoundEvent, 'id'>[] = [
      {
        category: 'doorbell',
        rawLabel: 'Doorbell chime (demo sample)',
        confidence: 0.91,
        priority: 'medium',
        source: 'demo',
        modelName: 'demo-simulator',
        explanation: 'Preloaded sample event demonstrating how a doorbell chime appears in SoundHalo.',
        recommendedAction: 'Check the front door, intercom screen, or delivery notification.',
        visualAlert: 'blue_pulse',
        ledColor: '#3B82F6',
        hapticPattern: 'two_short',
        hapticLabel: 'Two short vibrations',
        alertStatus: 'delivered',
        suppressionReason: null,
        acknowledged: true,
        acknowledgedAt: hoursAgo(4, 10),
        timestamp: hoursAgo(4, 12),
      },
      {
        category: 'vehicle_horn',
        rawLabel: 'Car horn honking (demo sample)',
        confidence: 0.84,
        priority: 'high',
        source: 'demo',
        modelName: 'demo-simulator',
        explanation: 'Preloaded sample event demonstrating a high-priority outdoor traffic horn alert.',
        recommendedAction: 'Pause and scan both directions carefully before stepping or crossing.',
        visualAlert: 'orange_flash',
        ledColor: '#F97316',
        hapticPattern: 'three_short',
        hapticLabel: 'Three short vibrations',
        alertStatus: 'delivered',
        suppressionReason: null,
        acknowledged: true,
        acknowledgedAt: hoursAgo(3, 25),
        timestamp: hoursAgo(3, 28),
      },
      {
        category: 'baby_crying',
        rawLabel: 'Infant cry (demo sample)',
        confidence: 0.87,
        priority: 'high',
        source: 'demo',
        modelName: 'demo-simulator',
        explanation: 'Preloaded sample event showing how nursery cries trigger gentle repeating haptics.',
        recommendedAction: 'Check on the baby or inspect the nursery room monitor.',
        visualAlert: 'amber_glow',
        ledColor: '#F59E0B',
        hapticPattern: 'gentle_repeat',
        hapticLabel: 'Repeated gentle vibrations',
        alertStatus: 'delivered',
        suppressionReason: null,
        acknowledged: true,
        acknowledgedAt: hoursAgo(2, 15),
        timestamp: hoursAgo(2, 18),
      },
      {
        category: 'doorbell',
        rawLabel: 'Intercom buzzer (demo sample)',
        confidence: 0.79,
        priority: 'medium',
        source: 'demo',
        modelName: 'demo-simulator',
        explanation: 'Preloaded sample event demonstrating duplicate-free doorbell logging.',
        recommendedAction: 'Check the front door, intercom screen, or delivery notification.',
        visualAlert: 'blue_pulse',
        ledColor: '#3B82F6',
        hapticPattern: 'two_short',
        hapticLabel: 'Two short vibrations',
        alertStatus: 'delivered',
        suppressionReason: null,
        acknowledged: true,
        acknowledgedAt: hoursAgo(1, 40),
        timestamp: hoursAgo(1, 42),
      },
      {
        category: 'glass_breaking',
        rawLabel: 'Breaking glass (demo sample)',
        confidence: 0.76,
        priority: 'high',
        source: 'demo',
        modelName: 'demo-simulator',
        explanation: 'Preloaded sample event showing sudden brittle impact detection and purple visual cue.',
        recommendedAction: 'Verify windows, doors, and floor safety carefully before moving barefoot.',
        visualAlert: 'purple_burst',
        ledColor: '#8B5CF6',
        hapticPattern: 'three_urgent',
        hapticLabel: 'Three urgent pulses',
        alertStatus: 'delivered',
        suppressionReason: null,
        acknowledged: true,
        acknowledgedAt: hoursAgo(0, 50),
        timestamp: hoursAgo(0, 52),
      },
      {
        category: 'fire_alarm',
        rawLabel: 'Smoke detector siren (demo sample)',
        confidence: 0.94,
        priority: 'critical',
        source: 'demo',
        modelName: 'demo-simulator',
        explanation: 'Preloaded sample event illustrating critical emergency alert precedence.',
        recommendedAction: 'Check your surroundings immediately and follow your emergency evacuation plan.',
        visualAlert: 'red_flash',
        ledColor: '#EF4444',
        hapticPattern: 'urgent_pulses',
        hapticLabel: 'Repeated urgent vibrations',
        alertStatus: 'delivered',
        suppressionReason: null,
        acknowledged: true,
        acknowledgedAt: hoursAgo(0, 22),
        timestamp: hoursAgo(0, 24),
      },
    ];

    for (const evt of demoSeed) {
      insertEventWithDb(db, evt);
    }

    db.prepare(
      'INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)'
    ).run('demo_seeded', JSON.stringify(true), now.toISOString());
  }
}

function rowToEvent(row: Record<string, unknown>): SoundEvent {
  return {
    id: String(row.id),
    category: row.category as SoundCategoryId,
    rawLabel: String(row.raw_label),
    confidence: Number(row.confidence),
    priority: row.priority as AlertPriority,
    source: row.source as EventSource,
    modelName: String(row.model_name),
    explanation: String(row.explanation),
    recommendedAction: String(row.recommended_action),
    visualAlert: row.visual_alert as VisualAlertId,
    ledColor: String(row.led_color),
    hapticPattern: row.haptic_pattern as HapticPatternId,
    hapticLabel: String(row.haptic_label),
    alertStatus: row.alert_status as AlertStatus,
    suppressionReason: row.suppression_reason ? String(row.suppression_reason) : null,
    acknowledged: Boolean(row.acknowledged),
    acknowledgedAt: row.acknowledged_at ? String(row.acknowledged_at) : null,
    timestamp: String(row.timestamp),
    loudnessDb:
      row.loudness_db !== null && row.loudness_db !== undefined
        ? Number(row.loudness_db)
        : null,
    loudnessLevel: row.loudness_level ? (row.loudness_level as LoudnessLevel) : null,
    durationMs:
      row.duration_ms !== null && row.duration_ms !== undefined
        ? Number(row.duration_ms)
        : null,
    latencyMs:
      row.latency_ms !== null && row.latency_ms !== undefined
        ? Number(row.latency_ms)
        : null,
    userFeedback: row.user_feedback ? (row.user_feedback as UserFeedbackType) : null,
    correctedCategory: row.corrected_category
      ? (row.corrected_category as SoundCategoryId)
      : null,
    feedbackAt: row.feedback_at ? String(row.feedback_at) : null,
  };
}

function insertEventWithDb(db: DatabaseSync, input: Omit<SoundEvent, 'id'>): SoundEvent {
  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO events (
      id, category, raw_label, confidence, priority, source, model_name,
      explanation, recommended_action, visual_alert, led_color, haptic_pattern,
      haptic_label, alert_status, suppression_reason, acknowledged, acknowledged_at, timestamp,
      loudness_db, loudness_level, duration_ms, latency_ms, user_feedback, corrected_category, feedback_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.category,
    input.rawLabel,
    input.confidence,
    input.priority,
    input.source,
    input.modelName,
    input.explanation,
    input.recommendedAction,
    input.visualAlert,
    input.ledColor,
    input.hapticPattern,
    input.hapticLabel,
    input.alertStatus,
    input.suppressionReason ?? null,
    input.acknowledged ? 1 : 0,
    input.acknowledgedAt ?? null,
    input.timestamp,
    input.loudnessDb ?? null,
    input.loudnessLevel ?? null,
    input.durationMs ?? null,
    input.latencyMs ?? null,
    input.userFeedback ?? null,
    input.correctedCategory ?? null,
    input.feedbackAt ?? null
  );
  return { id, ...input };
}

export function insertEvent(input: Omit<SoundEvent, 'id'>): SoundEvent {
  return insertEventWithDb(getDb(), input);
}

export interface ListEventsQuery {
  search?: string;
  category?: string;
  priority?: string;
  date?: string; // YYYY-MM-DD
  sort?: 'newest' | 'oldest';
  limit?: number;
}

export function listEvents(query: ListEventsQuery = {}): SoundEvent[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (query.category && query.category !== 'all') {
    clauses.push('category = ?');
    params.push(query.category);
  }
  if (query.priority && query.priority !== 'all') {
    clauses.push('priority = ?');
    params.push(query.priority);
  }
  if (query.date) {
    clauses.push('substr(timestamp, 1, 10) = ?');
    params.push(query.date);
  }
  if (query.search && query.search.trim()) {
    const like = `%${query.search.trim().toLowerCase()}%`;
    clauses.push(
      '(LOWER(category) LIKE ? OR LOWER(raw_label) LIKE ? OR LOWER(explanation) LIKE ? OR LOWER(recommended_action) LIKE ?)'
    );
    params.push(like, like, like, like);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const order = query.sort === 'oldest' ? 'ASC' : 'DESC';
  const limit = Math.max(1, Math.min(500, Number(query.limit ?? 200)));

  const stmt = db.prepare(`SELECT * FROM events ${where} ORDER BY timestamp ${order} LIMIT ?`);
  const rows = stmt.all(...params, limit) as Record<string, unknown>[];
  return rows.map(rowToEvent);
}

export function getEventById(id: string): SoundEvent | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToEvent(row) : null;
}

export function acknowledgeEvent(id: string, acknowledged: boolean): SoundEvent | null {
  const db = getDb();
  const ackAt = acknowledged ? new Date().toISOString() : null;
  const info = db
    .prepare('UPDATE events SET acknowledged = ?, acknowledged_at = ? WHERE id = ?')
    .run(acknowledged ? 1 : 0, ackAt, id);
  if (info.changes === 0) return null;
  return getEventById(id);
}

export function updateEventFeedback(
  id: string,
  feedback: UserFeedbackType,
  correctedCategory: SoundCategoryId | null = null
): SoundEvent | null {
  const db = getDb();
  const feedbackAt = new Date().toISOString();
  const info = db
    .prepare(
      'UPDATE events SET user_feedback = ?, corrected_category = ?, feedback_at = ? WHERE id = ?'
    )
    .run(feedback, correctedCategory, feedbackAt, id);
  if (info.changes === 0) return null;
  return getEventById(id);
}

export function clearAllEvents(): number {
  const db = getDb();
  const info = db.prepare('DELETE FROM events').run();
  return Number(info.changes);
}

export function getAlertConfigs(): AlertConfig[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT config_json FROM alert_configs ORDER BY rowid ASC')
    .all() as { config_json: string }[];
  if (rows.length === 0) return DEFAULT_ALERT_CONFIGS;
  return rows.map((r) => JSON.parse(r.config_json) as AlertConfig);
}

export function saveAlertConfigs(configs: AlertConfig[]): AlertConfig[] {
  const db = getDb();
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO alert_configs (category, config_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(category) DO UPDATE SET
      config_json = excluded.config_json,
      updated_at = excluded.updated_at
  `);
  for (const cfg of configs) {
    upsert.run(cfg.category, JSON.stringify(cfg), now);
  }
  return getAlertConfigs();
}

export function getSettings(): AppSettings {
  const db = getDb();
  const row = db
    .prepare('SELECT value_json FROM settings WHERE key = ?')
    .get('app_settings') as { value_json: string } | undefined;
  if (!row) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...(JSON.parse(row.value_json) as Partial<AppSettings>),
    quietHours: {
      ...DEFAULT_SETTINGS.quietHours,
      ...((JSON.parse(row.value_json) as Partial<AppSettings>).quietHours ?? {}),
    },
  };
}

export function saveSettings(next: AppSettings): AppSettings {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO settings (key, value_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value_json = excluded.value_json,
      updated_at = excluded.updated_at
  `).run('app_settings', JSON.stringify(next), now);
  return getSettings();
}

export function queueMqttPayload(payload: MqttAlertPayload, status: 'queued' | 'skipped_disconnected'): void {
  const db = getDb();
  db.prepare(
    'INSERT INTO mqtt_outbox (id, payload_json, status, created_at) VALUES (?, ?, ?, ?)'
  ).run(crypto.randomUUID(), JSON.stringify(payload), status, new Date().toISOString());
}

export function getLastMqttPayload(): { payload: MqttAlertPayload | null; count: number } {
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM mqtt_outbox').get() as {
    count: number;
  };
  const last = db
    .prepare('SELECT payload_json FROM mqtt_outbox ORDER BY created_at DESC LIMIT 1')
    .get() as { payload_json: string } | undefined;
  return {
    payload: last ? (JSON.parse(last.payload_json) as MqttAlertPayload) : null,
    count: Number(countRow.count),
  };
}

export function getEventCounts(): {
  today: number;
  criticalToday: number;
  unacknowledged: number;
  total: number;
} {
  const db = getDb();
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const totalRow = db.prepare('SELECT COUNT(*) AS count FROM events').get() as { count: number };
  const todayRow = db
    .prepare('SELECT COUNT(*) AS count FROM events WHERE substr(timestamp, 1, 10) = ?')
    .get(todayPrefix) as { count: number };
  const criticalRow = db
    .prepare(
      'SELECT COUNT(*) AS count FROM events WHERE substr(timestamp, 1, 10) = ? AND priority = ?'
    )
    .get(todayPrefix, 'critical') as { count: number };
  const unackRow = db
    .prepare(
      'SELECT COUNT(*) AS count FROM events WHERE acknowledged = 0 AND alert_status = ?'
    )
    .get('delivered') as { count: number };

  return {
    today: Number(todayRow.count),
    criticalToday: Number(criticalRow.count),
    unacknowledged: Number(unackRow.count),
    total: Number(totalRow.count),
  };
}
