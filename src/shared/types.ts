export type SoundCategoryId =
  | 'doorbell'
  | 'vehicle_horn'
  | 'fire_alarm'
  | 'baby_crying'
  | 'glass_breaking'
  | 'unknown';

export type AlertPriority = 'critical' | 'high' | 'medium' | 'low';

export type EventSource = 'ai_gemini' | 'ai_yamnet' | 'demo';

export type AlertStatus =
  | 'delivered'
  | 'suppressed_quiet_hours'
  | 'suppressed_duplicate'
  | 'suppressed_loudness'
  | 'below_threshold'
  | 'category_disabled';

export type LoudnessLevel = 'soft' | 'moderate' | 'loud';

export type MinLoudnessGate = 'any' | LoudnessLevel;

export type EnvironmentProfileId = 'home' | 'commute' | 'work' | 'sleep';

export type HapticMode = 'tacton' | 'simple';

export type UserFeedbackType = 'confirmed' | 'false_alarm' | 'relabelled';

export type HapticPatternId =
  | 'two_short'
  | 'three_short'
  | 'urgent_pulses'
  | 'gentle_repeat'
  | 'three_urgent'
  | 'single_soft';

export type VisualAlertId =
  | 'blue_pulse'
  | 'orange_flash'
  | 'red_flash'
  | 'amber_glow'
  | 'purple_burst'
  | 'cyan_soft';

export interface AlertConfig {
  category: Exclude<SoundCategoryId, 'unknown'>;
  label: string;
  description: string;
  enabled: boolean;
  priority: AlertPriority;
  minConfidence: number; // 0.30 - 0.99
  ledColor: string; // hex
  ledColorName: string;
  visualAlert: VisualAlertId;
  hapticPattern: HapticPatternId;
  hapticLabel: string;
  suggestedAction: string;
  duplicateSuppressionMs: number;
  isEmergency: boolean;
}

export interface SoundEvent {
  id: string;
  category: SoundCategoryId;
  rawLabel: string;
  confidence: number; // 0..1
  priority: AlertPriority;
  source: EventSource;
  modelName: string;
  explanation: string;
  recommendedAction: string;
  visualAlert: VisualAlertId;
  ledColor: string;
  hapticPattern: HapticPatternId;
  hapticLabel: string;
  alertStatus: AlertStatus;
  suppressionReason?: string | null;
  acknowledged: boolean;
  acknowledgedAt?: string | null;
  timestamp: string; // ISO-8601
  // SoundWatch-inspired acoustic & human-in-the-loop fields
  loudnessDb?: number | null;
  loudnessLevel?: LoudnessLevel | null;
  durationMs?: number | null;
  latencyMs?: number | null;
  userFeedback?: UserFeedbackType | null;
  correctedCategory?: SoundCategoryId | null;
  feedbackAt?: string | null;
}

export interface EnvironmentProfile {
  id: EnvironmentProfileId;
  label: string;
  shortNote: string;
  enabledCategories: Exclude<SoundCategoryId, 'unknown'>[];
  minLoudnessLevel: MinLoudnessGate;
  hapticIntensity: number;
  hapticMode: HapticMode;
  quietHoursEnabled: boolean;
}

export interface QuietHoursConfig {
  enabled: boolean;
  start: string; // HH:MM
  end: string; // HH:MM
}

export interface AppSettings {
  theme: 'dark' | 'light';
  userName: string;
  activeProfile: EnvironmentProfileId;
  hapticMode: HapticMode;
  hapticIntensity: number; // 0 - 100
  globalMinConfidence: number; // 0.30 - 0.95
  minLoudnessLevel: MinLoudnessGate;
  quietHours: QuietHoursConfig;
  visualFlashing: boolean;
  reducedMotionAlerts: boolean;
  highContrast: boolean;
  browserNotifications: boolean;
  localProcessingOnly: boolean;
  storeRawAudio: boolean; // Always false by default per privacy spec
  mqttBrokerUrl: string;
  deviceId: string;
  pythonInferenceUrl: string;
  preferredInferenceBackend: 'auto' | 'python_yamnet' | 'gemini_audio';
}

export interface CategoryFeedbackStats {
  category: Exclude<SoundCategoryId, 'unknown'>;
  totalReviewed: number;
  confirmed: number;
  falseAlarms: number;
  relabelled: number;
  precision: number | null; // 0..1 based solely on user reviews
  suggestion: string | null;
}

export interface MqttAlertPayload {
  device_id: string;
  sound: SoundCategoryId;
  priority: AlertPriority;
  confidence: number;
  visual_alert: VisualAlertId;
  haptic_pattern: HapticPatternId;
  timestamp: string;
}

export interface DeviceStatus {
  deviceId: string;
  connected: boolean;
  connectionMode: 'disconnected' | 'mqtt_configured' | 'usb_serial';
  lastSeen: string | null;
  firmwareVersion: string;
  networkStatus: 'offline' | 'unreachable' | 'online';
  ledStatus: 'idle' | 'alerting' | 'unavailable';
  motorStatus: 'idle' | 'vibrating' | 'unavailable';
  mqttBrokerConfigured: boolean;
  mqttBrokerUrl: string;
  lastAlertPayload: MqttAlertPayload | null;
  queuedPayloadsCount: number;
  note: string;
}

export interface InferenceEngineStatus {
  available: boolean;
  activeBackend: 'python_yamnet' | 'gemini_audio' | 'none';
  modelName: string;
  statusLabel: 'Ready' | 'Unavailable' | 'Error';
  message: string;
  pythonService: {
    configured: boolean;
    reachable: boolean;
    url: string | null;
    modelStatus: string;
  };
  geminiService: {
    configured: boolean;
    modelName: string;
  };
}

export interface DetectionPipelineStatus {
  listening: boolean;
  paused: boolean;
  startedAt: string | null;
  processedChunks: number;
  lastError: string | null;
  lastLatencyMs?: number | null;
}

export interface SystemStatusResponse {
  healthy: boolean;
  timestamp: string;
  database: 'connected' | 'error';
  wsClients: number;
  detection: DetectionPipelineStatus;
  inference: InferenceEngineStatus;
  device: DeviceStatus;
  counts: {
    today: number;
    criticalToday: number;
    unacknowledged: number;
    total: number;
  };
}

export type NavSection =
  | 'overview'
  | 'live'
  | 'glance'
  | 'history'
  | 'alerts'
  | 'personalisation'
  | 'devices'
  | 'settings';
