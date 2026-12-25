import type {
  AlertConfig,
  AlertPriority,
  AlertStatus,
  AppSettings,
  CategoryFeedbackStats,
  EnvironmentProfile,
  EventSource,
  HapticMode,
  HapticPatternId,
  LoudnessLevel,
  MinLoudnessGate,
  MqttAlertPayload,
  SoundCategoryId,
  SoundEvent,
  VisualAlertId,
} from './types';

export const PRIORITY_RANK: Record<AlertPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export const LOUDNESS_RANK: Record<LoudnessLevel, number> = {
  soft: 1,
  moderate: 2,
  loud: 3,
};

export const SOUND_CATEGORIES: Exclude<SoundCategoryId, 'unknown'>[] = [
  'doorbell',
  'vehicle_horn',
  'fire_alarm',
  'baby_crying',
  'glass_breaking',
];

export const ENVIRONMENT_PROFILES: EnvironmentProfile[] = [
  {
    id: 'home',
    label: 'Home',
    shortNote: 'Doorbell, baby crying, glass breaking, and fire alarm.',
    enabledCategories: ['doorbell', 'fire_alarm', 'baby_crying', 'glass_breaking'],
    minLoudnessLevel: 'any',
    hapticIntensity: 80,
    hapticMode: 'tacton',
    quietHoursEnabled: false,
  },
  {
    id: 'commute',
    label: 'Commute',
    shortNote: 'Vehicle horns and emergency sirens; filters faint noise.',
    enabledCategories: ['vehicle_horn', 'fire_alarm'],
    minLoudnessLevel: 'moderate',
    hapticIntensity: 95,
    hapticMode: 'tacton',
    quietHoursEnabled: false,
  },
  {
    id: 'work',
    label: 'Public / Work',
    shortNote: 'Reduces alert fatigue with simple nudge haptics and loud gate.',
    enabledCategories: ['fire_alarm', 'vehicle_horn', 'doorbell'],
    minLoudnessLevel: 'loud',
    hapticIntensity: 60,
    hapticMode: 'simple',
    quietHoursEnabled: false,
  },
  {
    id: 'sleep',
    label: 'Sleep',
    shortNote: 'Quiet hours enabled. Fire alarm and baby crying stay active.',
    enabledCategories: ['fire_alarm', 'baby_crying', 'glass_breaking'],
    minLoudnessLevel: 'soft',
    hapticIntensity: 90,
    hapticMode: 'tacton',
    quietHoursEnabled: true,
  },
];

export const DEFAULT_ALERT_CONFIGS: AlertConfig[] = [
  {
    category: 'doorbell',
    label: 'Doorbell',
    description: 'Home intercom chimes, buzzers, electronic or mechanical doorbells.',
    enabled: true,
    priority: 'medium',
    minConfidence: 0.62,
    ledColor: '#3B82F6',
    ledColorName: 'Blue',
    visualAlert: 'blue_pulse',
    hapticPattern: 'two_short',
    hapticLabel: 'Two short vibrations',
    suggestedAction: 'Check the front door, intercom screen, or delivery notification.',
    duplicateSuppressionMs: 12000,
    isEmergency: false,
  },
  {
    category: 'vehicle_horn',
    label: 'Vehicle horn',
    description: 'Car, truck, bus, or motorcycle horns signaling nearby traffic hazards.',
    enabled: true,
    priority: 'high',
    minConfidence: 0.6,
    ledColor: '#F97316',
    ledColorName: 'Orange',
    visualAlert: 'orange_flash',
    hapticPattern: 'three_short',
    hapticLabel: 'Three short vibrations',
    suggestedAction: 'Pause and scan both directions carefully before stepping or crossing.',
    duplicateSuppressionMs: 8000,
    isEmergency: false,
  },
  {
    category: 'fire_alarm',
    label: 'Fire alarm',
    description: 'Smoke detectors, building fire bells, and emergency evacuation sirens.',
    enabled: true,
    priority: 'critical',
    minConfidence: 0.55,
    ledColor: '#EF4444',
    ledColorName: 'Red',
    visualAlert: 'red_flash',
    hapticPattern: 'urgent_pulses',
    hapticLabel: 'Repeated urgent vibrations',
    suggestedAction: 'Check your surroundings immediately and follow your emergency evacuation plan.',
    duplicateSuppressionMs: 5000,
    isEmergency: true,
  },
  {
    category: 'baby_crying',
    label: 'Baby crying',
    description: 'Infant distress cries, sustained wailing, or nursery monitor vocalisations.',
    enabled: true,
    priority: 'high',
    minConfidence: 0.62,
    ledColor: '#F59E0B',
    ledColorName: 'Amber',
    visualAlert: 'amber_glow',
    hapticPattern: 'gentle_repeat',
    hapticLabel: 'Repeated gentle vibrations',
    suggestedAction: 'Check on the baby or inspect the nursery room monitor.',
    duplicateSuppressionMs: 15000,
    isEmergency: false,
  },
  {
    category: 'glass_breaking',
    label: 'Glass breaking',
    description: 'Sharp window shatters, dropped glassware, or sudden brittle impact sounds.',
    enabled: true,
    priority: 'high',
    minConfidence: 0.6,
    ledColor: '#8B5CF6',
    ledColorName: 'Purple',
    visualAlert: 'purple_burst',
    hapticPattern: 'three_urgent',
    hapticLabel: 'Three urgent pulses',
    suggestedAction: 'Verify windows, doors, and floor safety carefully before moving barefoot.',
    duplicateSuppressionMs: 10000,
    isEmergency: false,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  userName: 'Maya Chen',
  activeProfile: 'home',
  hapticMode: 'tacton',
  hapticIntensity: 80,
  globalMinConfidence: 0.6,
  minLoudnessLevel: 'any',
  quietHours: {
    enabled: false,
    start: '22:30',
    end: '07:00',
  },
  visualFlashing: true,
  reducedMotionAlerts: false,
  highContrast: false,
  browserNotifications: false,
  localProcessingOnly: true,
  storeRawAudio: false,
  mqttBrokerUrl: '',
  deviceId: 'soundhalo-pi-001',
  pythonInferenceUrl: '',
  preferredInferenceBackend: 'auto',
};

export const HAPTIC_PATTERNS: Record<
  HapticPatternId,
  { label: string; description: string; segments: number[] }
> = {
  two_short: {
    label: 'Two short vibrations',
    description: 'Calm double tap for everyday awareness.',
    segments: [180, 120, 180],
  },
  three_short: {
    label: 'Three short vibrations',
    description: 'Distinct triple buzz for approaching hazards.',
    segments: [140, 100, 140, 100, 140],
  },
  urgent_pulses: {
    label: 'Repeated urgent vibrations',
    description: 'High-intensity repeating cadence for emergencies.',
    segments: [260, 90, 260, 90, 260, 90, 420],
  },
  gentle_repeat: {
    label: 'Repeated gentle vibrations',
    description: 'Soft rolling pulses designed for nursery alerts.',
    segments: [240, 180, 240, 180, 240],
  },
  three_urgent: {
    label: 'Three urgent pulses',
    description: 'Sharp triple burst for sudden impact sounds.',
    segments: [300, 90, 300, 90, 300],
  },
  single_soft: {
    label: 'Single soft pulse',
    description: 'Subtle single nudge to glance at the screen.',
    segments: [150],
  },
};

export const VISUAL_ALERT_OPTIONS: { id: VisualAlertId; label: string }[] = [
  { id: 'blue_pulse', label: 'Blue pulse' },
  { id: 'orange_flash', label: 'Orange flash' },
  { id: 'red_flash', label: 'Red flash' },
  { id: 'amber_glow', label: 'Amber glow' },
  { id: 'purple_burst', label: 'Purple burst' },
  { id: 'cyan_soft', label: 'Cyan soft glow' },
];

export const LABEL_TO_CATEGORY_MAP: Array<{
  category: Exclude<SoundCategoryId, 'unknown'>;
  keywords: string[];
}> = [
  {
    category: 'fire_alarm',
    keywords: [
      'fire alarm',
      'smoke detector',
      'smoke alarm',
      'fire engine',
      'siren',
      'civil defense',
      'alarm bell',
      'emergency alarm',
      'evacuation',
    ],
  },
  {
    category: 'doorbell',
    keywords: ['doorbell', 'ding-dong', 'chime', 'buzzer', 'intercom', 'door chime'],
  },
  {
    category: 'vehicle_horn',
    keywords: ['vehicle horn', 'car horn', 'honking', 'toot', 'air horn', 'truck horn', 'horn'],
  },
  {
    category: 'baby_crying',
    keywords: ['baby cry', 'baby crying', 'infant cry', 'crying, sobbing', 'wail', 'infant'],
  },
  {
    category: 'glass_breaking',
    keywords: ['glass', 'shatter', 'breaking glass', 'smash', 'crash glass'],
  },
];

export function mapExternalLabelToCategory(rawLabel: string): SoundCategoryId {
  const normalized = rawLabel.trim().toLowerCase();
  if (!normalized) return 'unknown';

  if ((SOUND_CATEGORIES as string[]).includes(normalized)) {
    return normalized as Exclude<SoundCategoryId, 'unknown'>;
  }

  for (const entry of LABEL_TO_CATEGORY_MAP) {
    if (entry.keywords.some((kw) => normalized.includes(kw))) {
      return entry.category;
    }
  }
  return 'unknown';
}

/**
 * Converts relative RMS dBFS (-90..0) into a plain-language loudness tier.
 */
export function classifyLoudness(dbfs: number): LoudnessLevel {
  if (!Number.isFinite(dbfs) || dbfs < -36) return 'soft';
  if (dbfs < -19) return 'moderate';
  return 'loud';
}

export function getLoudnessLabel(level: LoudnessLevel | null | undefined): string {
  switch (level) {
    case 'soft':
      return 'Soft';
    case 'moderate':
      return 'Moderate';
    case 'loud':
      return 'Loud';
    default:
      return 'Unknown';
  }
}

export function getMinLoudnessLabel(gate: MinLoudnessGate): string {
  switch (gate) {
    case 'any':
      return 'All volumes';
    case 'soft':
      return 'Soft & louder';
    case 'moderate':
      return 'Moderate & louder';
    case 'loud':
      return 'Loud only';
  }
}

export function meetsLoudnessGate(
  eventLevel: LoudnessLevel | null | undefined,
  gate: MinLoudnessGate
): boolean {
  if (gate === 'any' || !eventLevel) return true;
  return LOUDNESS_RANK[eventLevel] >= LOUDNESS_RANK[gate];
}

export function formatDurationLabel(durationMs: number | null | undefined): string | null {
  if (durationMs === null || durationMs === undefined || !Number.isFinite(durationMs) || durationMs <= 0) {
    return null;
  }
  if (durationMs < 1000) return `${Math.round(durationMs)} ms`;
  return `${(durationMs / 1000).toFixed(1)}s`;
}

/**
 * Returns the effective haptic pattern honoring Simple vs Distinct Tacton mode.
 * Critical emergency alerts always retain urgent pulsing patterns.
 */
export function getEffectiveHapticPattern(
  configuredPattern: HapticPatternId,
  hapticMode: HapticMode,
  isEmergency = false
): HapticPatternId {
  if (isEmergency || hapticMode === 'tacton') return configuredPattern;
  return 'single_soft';
}

export function getHapticVibrationArray(
  pattern: HapticPatternId,
  intensity = 80
): number[] {
  const base = HAPTIC_PATTERNS[pattern]?.segments ?? HAPTIC_PATTERNS.single_soft.segments;
  const clamped = Math.max(0.2, Math.min(1, intensity / 100));
  return base.map((ms, index) => (index % 2 === 0 ? Math.max(40, Math.round(ms * clamped)) : ms));
}

export function applyEnvironmentProfile(
  profile: EnvironmentProfile,
  currentSettings: AppSettings,
  currentConfigs: AlertConfig[]
): { settings: AppSettings; configs: AlertConfig[] } {
  const nextSettings: AppSettings = {
    ...currentSettings,
    activeProfile: profile.id,
    minLoudnessLevel: profile.minLoudnessLevel,
    hapticIntensity: profile.hapticIntensity,
    hapticMode: profile.hapticMode,
    quietHours: {
      ...currentSettings.quietHours,
      enabled: profile.quietHoursEnabled,
    },
  };

  const nextConfigs = currentConfigs.map((cfg) => ({
    ...cfg,
    // Emergency fire alarms are always kept enabled by profile switches.
    enabled: cfg.isEmergency ? true : profile.enabledCategories.includes(cfg.category),
  }));

  return { settings: nextSettings, configs: nextConfigs };
}

function parseTimeToMinutes(hhmm: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function isWithinQuietHours(
  nowDate: Date,
  startHHMM: string,
  endHHMM: string
): boolean {
  const start = parseTimeToMinutes(startHHMM);
  const end = parseTimeToMinutes(endHHMM);
  if (start === null || end === null || start === end) return false;

  const current = nowDate.getHours() * 60 + nowDate.getMinutes();
  if (start < end) {
    return current >= start && current < end;
  }
  return current >= start || current < end;
}

export function shouldSuppressDuplicate(
  recentEvents: Pick<SoundEvent, 'category' | 'timestamp' | 'alertStatus'>[],
  category: SoundCategoryId,
  nowMs: number,
  suppressionWindowMs: number
): boolean {
  if (category === 'unknown' || suppressionWindowMs <= 0) return false;
  return recentEvents.some((ev) => {
    if (ev.category !== category || ev.alertStatus !== 'delivered') return false;
    const evTime = Date.parse(ev.timestamp);
    if (Number.isNaN(evTime)) return false;
    const delta = nowMs - evTime;
    return delta >= 0 && delta < suppressionWindowMs;
  });
}

export interface AlertEvaluationInput {
  category: SoundCategoryId;
  confidence: number;
  source: EventSource;
  config: AlertConfig | undefined;
  settings: AppSettings;
  recentEvents: Pick<SoundEvent, 'category' | 'timestamp' | 'alertStatus'>[];
  loudnessLevel?: LoudnessLevel | null;
  nowDate?: Date;
  bypassDuplicateSuppression?: boolean;
  bypassLoudnessGate?: boolean;
}

export interface AlertEvaluationResult {
  alertStatus: AlertStatus;
  shouldAlert: boolean;
  priority: AlertPriority;
  suppressionReason: string | null;
  effectiveThreshold: number;
}

export function evaluateAlertDecision(
  input: AlertEvaluationInput
): AlertEvaluationResult {
  const {
    category,
    confidence,
    config,
    settings,
    recentEvents,
    loudnessLevel,
    nowDate = new Date(),
    bypassDuplicateSuppression = false,
    bypassLoudnessGate = false,
  } = input;

  if (category === 'unknown' || !config) {
    return {
      alertStatus: 'below_threshold',
      shouldAlert: false,
      priority: 'low',
      suppressionReason: 'Sound did not match a configured SoundHalo alert category with sufficient confidence.',
      effectiveThreshold: settings.globalMinConfidence,
    };
  }

  const effectiveThreshold = Math.max(
    config.minConfidence,
    config.isEmergency ? Math.min(config.minConfidence, settings.globalMinConfidence) : settings.globalMinConfidence
  );

  if (!config.enabled) {
    return {
      alertStatus: 'category_disabled',
      shouldAlert: false,
      priority: config.priority,
      suppressionReason: `${config.label} alerts are disabled in Alert Intelligence.`,
      effectiveThreshold,
    };
  }

  if (confidence < effectiveThreshold) {
    return {
      alertStatus: 'below_threshold',
      shouldAlert: false,
      priority: config.priority,
      suppressionReason: `Confidence (${Math.round(confidence * 100)}%) is below threshold (${Math.round(effectiveThreshold * 100)}%).`,
      effectiveThreshold,
    };
  }

  // Emergency alerts MUST NEVER be suppressed by loudness gates or quiet hours.
  if (
    !bypassLoudnessGate &&
    !config.isEmergency &&
    config.priority !== 'critical' &&
    !meetsLoudnessGate(loudnessLevel, settings.minLoudnessLevel)
  ) {
    return {
      alertStatus: 'suppressed_loudness',
      shouldAlert: false,
      priority: config.priority,
      suppressionReason: `Sound was ${getLoudnessLabel(loudnessLevel).toLowerCase()}, below the ${getMinLoudnessLabel(settings.minLoudnessLevel).toLowerCase()} filter.`,
      effectiveThreshold,
    };
  }

  if (
    !config.isEmergency &&
    config.priority !== 'critical' &&
    settings.quietHours.enabled &&
    isWithinQuietHours(nowDate, settings.quietHours.start, settings.quietHours.end)
  ) {
    return {
      alertStatus: 'suppressed_quiet_hours',
      shouldAlert: false,
      priority: config.priority,
      suppressionReason: `Muted during quiet hours (${settings.quietHours.start}–${settings.quietHours.end}).`,
      effectiveThreshold,
    };
  }

  if (
    !bypassDuplicateSuppression &&
    shouldSuppressDuplicate(
      recentEvents,
      category,
      nowDate.getTime(),
      config.duplicateSuppressionMs
    )
  ) {
    return {
      alertStatus: 'suppressed_duplicate',
      shouldAlert: false,
      priority: config.priority,
      suppressionReason: `Duplicate ${config.label.toLowerCase()} event suppressed within ${Math.round(config.duplicateSuppressionMs / 1000)}s window.`,
      effectiveThreshold,
    };
  }

  return {
    alertStatus: 'delivered',
    shouldAlert: true,
    priority: config.priority,
    suppressionReason: null,
    effectiveThreshold,
  };
}

/**
 * Summarizes real human-in-the-loop reviews per category to guide threshold tuning.
 */
export function computeFeedbackStats(events: SoundEvent[]): CategoryFeedbackStats[] {
  return SOUND_CATEGORIES.map((category) => {
    const reviewed = events.filter(
      (ev) => ev.category === category && Boolean(ev.userFeedback)
    );
    const confirmed = reviewed.filter((ev) => ev.userFeedback === 'confirmed').length;
    const falseAlarms = reviewed.filter((ev) => ev.userFeedback === 'false_alarm').length;
    const relabelled = reviewed.filter((ev) => ev.userFeedback === 'relabelled').length;
    const totalReviewed = reviewed.length;
    const precision = totalReviewed > 0 ? confirmed / totalReviewed : null;

    let suggestion: string | null = null;
    if (falseAlarms >= 2 && (precision === null || precision < 0.7)) {
      suggestion = 'Multiple false alarms reported — consider raising minimum confidence by 5–10%.';
    } else if (relabelled >= 2) {
      suggestion = 'Frequently relabelled — check microphone placement or raise threshold.';
    } else if (totalReviewed > 0 && precision !== null && precision < 0.7) {
      suggestion = 'Early false alarm or relabel — monitor before adjusting threshold.';
    }

    return {
      category,
      totalReviewed,
      confirmed,
      falseAlarms,
      relabelled,
      precision,
      suggestion,
    };
  });
}

export function selectActiveBannerAlert(events: SoundEvent[]): SoundEvent | null {
  const candidates = events.filter(
    (ev) => !ev.acknowledged && ev.alertStatus === 'delivered' && ev.category !== 'unknown'
  );
  if (candidates.length === 0) return null;

  return candidates.reduce((best, current) => {
    const bestRank = PRIORITY_RANK[best.priority];
    const currentRank = PRIORITY_RANK[current.priority];
    if (currentRank > bestRank) return current;
    if (currentRank === bestRank) {
      return Date.parse(current.timestamp) > Date.parse(best.timestamp) ? current : best;
    }
    return best;
  });
}

export function buildMqttPayload(
  event: Pick<
    SoundEvent,
    'category' | 'priority' | 'confidence' | 'visualAlert' | 'hapticPattern' | 'timestamp'
  >,
  deviceId: string
): MqttAlertPayload {
  return {
    device_id: deviceId || 'soundhalo-pi-001',
    sound: event.category,
    priority: event.priority,
    confidence: Number(event.confidence.toFixed(2)),
    visual_alert: event.visualAlert,
    haptic_pattern: event.hapticPattern,
    timestamp: event.timestamp,
  };
}

function escapeCsvCell(value: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function formatEventsCsv(events: SoundEvent[]): string {
  const headers = [
    'ID',
    'Timestamp',
    'Category',
    'Raw Label',
    'Confidence (%)',
    'Priority',
    'Alert Status',
    'Source',
    'Model',
    'Loudness',
    'Duration (ms)',
    'Latency (ms)',
    'User Feedback',
    'Corrected Category',
    'Acknowledged',
    'Recommended Action',
  ];

  const rows = events.map((ev) => [
    ev.id,
    ev.timestamp,
    ev.category,
    ev.rawLabel,
    String(Math.round(ev.confidence * 100)),
    ev.priority,
    ev.alertStatus,
    ev.source,
    ev.modelName,
    ev.loudnessLevel ?? '',
    ev.durationMs !== null && ev.durationMs !== undefined ? String(Math.round(ev.durationMs)) : '',
    ev.latencyMs !== null && ev.latencyMs !== undefined ? String(Math.round(ev.latencyMs)) : '',
    ev.userFeedback ?? '',
    ev.correctedCategory ?? '',
    ev.acknowledged ? 'Yes' : 'No',
    ev.recommendedAction,
  ]);

  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\r\n');
}

export function getCategoryLabel(category: SoundCategoryId): string {
  switch (category) {
    case 'doorbell':
      return 'Doorbell';
    case 'vehicle_horn':
      return 'Vehicle horn';
    case 'fire_alarm':
      return 'Fire alarm';
    case 'baby_crying':
      return 'Baby crying';
    case 'glass_breaking':
      return 'Glass breaking';
    default:
      return 'Uncertain sound';
  }
}

export function getSourceLabel(source: EventSource): string {
  switch (source) {
    case 'ai_gemini':
      return 'AI (Gemini audio)';
    case 'ai_yamnet':
      return 'AI (YAMNet local)';
    case 'demo':
      return 'Demo simulation';
  }
}

export function getAlertStatusLabel(status: AlertStatus): string {
  switch (status) {
    case 'delivered':
      return 'Delivered';
    case 'suppressed_quiet_hours':
      return 'Muted (quiet hours)';
    case 'suppressed_duplicate':
      return 'Suppressed (duplicate)';
    case 'suppressed_loudness':
      return 'Filtered (quiet volume)';
    case 'below_threshold':
      return 'Below threshold';
    case 'category_disabled':
      return 'Category disabled';
  }
}
