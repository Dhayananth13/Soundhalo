import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ALERT_CONFIGS,
  DEFAULT_SETTINGS,
  ENVIRONMENT_PROFILES,
  applyEnvironmentProfile,
  buildMqttPayload,
  classifyLoudness,
  computeFeedbackStats,
  evaluateAlertDecision,
  formatEventsCsv,
  getEffectiveHapticPattern,
  isWithinQuietHours,
  mapExternalLabelToCategory,
  selectActiveBannerAlert,
} from './alertEngine';
import type { SoundEvent } from './types';

function getConfig(category: string) {
  return DEFAULT_ALERT_CONFIGS.find((c) => c.category === category);
}

test('mapExternalLabelToCategory maps YAMNet/AudioSet labels to SoundHalo categories', () => {
  assert.equal(mapExternalLabelToCategory('Doorbell'), 'doorbell');
  assert.equal(mapExternalLabelToCategory('Smoke detector, smoke alarm'), 'fire_alarm');
  assert.equal(mapExternalLabelToCategory('Vehicle horn, car horn, honking'), 'vehicle_horn');
  assert.equal(mapExternalLabelToCategory('Baby cry, infant cry'), 'baby_crying');
  assert.equal(mapExternalLabelToCategory('Shatter glass'), 'glass_breaking');
  assert.equal(mapExternalLabelToCategory('Background wind noise'), 'unknown');
});

test('isWithinQuietHours handles overnight and same-day windows', () => {
  const lateNight = new Date('2026-12-24T23:15:00');
  const earlyMorning = new Date('2026-12-24T06:30:00');
  const midday = new Date('2026-12-24T13:00:00');

  assert.equal(isWithinQuietHours(lateNight, '22:30', '07:00'), true);
  assert.equal(isWithinQuietHours(earlyMorning, '22:30', '07:00'), true);
  assert.equal(isWithinQuietHours(midday, '22:30', '07:00'), false);

  assert.equal(isWithinQuietHours(midday, '12:00', '14:00'), true);
  assert.equal(isWithinQuietHours(lateNight, '12:00', '14:00'), false);
});

test('quiet hours suppress non-critical alerts but NEVER suppress fire alarm', () => {
  const quietSettings = {
    ...DEFAULT_SETTINGS,
    quietHours: { enabled: true, start: '22:00', end: '07:00' },
  };
  const nightTime = new Date('2026-12-24T23:30:00');

  const doorbellDecision = evaluateAlertDecision({
    category: 'doorbell',
    confidence: 0.91,
    source: 'ai_gemini',
    config: getConfig('doorbell'),
    settings: quietSettings,
    recentEvents: [],
    nowDate: nightTime,
  });
  assert.equal(doorbellDecision.shouldAlert, false);
  assert.equal(doorbellDecision.alertStatus, 'suppressed_quiet_hours');

  const fireDecision = evaluateAlertDecision({
    category: 'fire_alarm',
    confidence: 0.89,
    source: 'ai_gemini',
    config: getConfig('fire_alarm'),
    settings: quietSettings,
    recentEvents: [],
    nowDate: nightTime,
  });
  assert.equal(fireDecision.shouldAlert, true);
  assert.equal(fireDecision.alertStatus, 'delivered');
  assert.equal(fireDecision.priority, 'critical');
});

test('loudness gate filters soft non-critical alerts but NEVER suppresses fire alarm', () => {
  const loudOnlySettings = { ...DEFAULT_SETTINGS, minLoudnessLevel: 'loud' as const };
  assert.equal(classifyLoudness(-44), 'soft');
  assert.equal(classifyLoudness(-28), 'moderate');
  assert.equal(classifyLoudness(-12), 'loud');

  const softDoorbell = evaluateAlertDecision({
    category: 'doorbell',
    confidence: 0.92,
    source: 'ai_gemini',
    config: getConfig('doorbell'),
    settings: loudOnlySettings,
    recentEvents: [],
    loudnessLevel: 'soft',
  });
  assert.equal(softDoorbell.shouldAlert, false);
  assert.equal(softDoorbell.alertStatus, 'suppressed_loudness');

  const softFireAlarm = evaluateAlertDecision({
    category: 'fire_alarm',
    confidence: 0.9,
    source: 'ai_gemini',
    config: getConfig('fire_alarm'),
    settings: loudOnlySettings,
    recentEvents: [],
    loudnessLevel: 'soft',
  });
  assert.equal(softFireAlarm.shouldAlert, true);
  assert.equal(softFireAlarm.alertStatus, 'delivered');
});

test('applyEnvironmentProfile updates settings and keeps fire alarm enabled', () => {
  const commute = ENVIRONMENT_PROFILES.find((p) => p.id === 'commute')!;
  const res = applyEnvironmentProfile(commute, DEFAULT_SETTINGS, DEFAULT_ALERT_CONFIGS);

  assert.equal(res.settings.activeProfile, 'commute');
  assert.equal(res.settings.minLoudnessLevel, 'moderate');
  assert.equal(res.configs.find((c) => c.category === 'vehicle_horn')?.enabled, true);
  assert.equal(res.configs.find((c) => c.category === 'doorbell')?.enabled, false);
  assert.equal(res.configs.find((c) => c.category === 'fire_alarm')?.enabled, true);
});

test('getEffectiveHapticPattern downgrades non-emergency alerts in simple mode', () => {
  assert.equal(getEffectiveHapticPattern('two_short', 'tacton', false), 'two_short');
  assert.equal(getEffectiveHapticPattern('two_short', 'simple', false), 'single_soft');
  assert.equal(getEffectiveHapticPattern('urgent_pulses', 'simple', true), 'urgent_pulses');
});

test('computeFeedbackStats computes user precision and threshold suggestions', () => {
  const sampleBase: Omit<SoundEvent, 'id' | 'userFeedback'> = {
    category: 'doorbell',
    rawLabel: 'Doorbell',
    confidence: 0.72,
    priority: 'medium',
    source: 'demo',
    modelName: 'demo-simulator',
    explanation: 'exp',
    recommendedAction: 'act',
    visualAlert: 'blue_pulse',
    ledColor: '#3B82F6',
    hapticPattern: 'two_short',
    hapticLabel: 'Two short vibrations',
    alertStatus: 'delivered',
    acknowledged: true,
    timestamp: '2026-12-25T10:00:00.000Z',
  };

  const stats = computeFeedbackStats([
    { ...sampleBase, id: '1', userFeedback: 'confirmed' },
    { ...sampleBase, id: '2', userFeedback: 'false_alarm' },
    { ...sampleBase, id: '3', userFeedback: 'false_alarm' },
  ]);

  const doorbell = stats.find((s) => s.category === 'doorbell')!;
  assert.equal(doorbell.totalReviewed, 3);
  assert.equal(doorbell.confirmed, 1);
  assert.equal(doorbell.falseAlarms, 2);
  assert.ok(doorbell.precision !== null && doorbell.precision < 0.4);
  assert.ok(doorbell.suggestion && doorbell.suggestion.includes('raising minimum confidence'));
});

test('duplicate suppression prevents repeated alerts within window', () => {
  const now = new Date('2026-12-24T10:00:05.000Z');
  const decision = evaluateAlertDecision({
    category: 'doorbell',
    confidence: 0.85,
    source: 'ai_gemini',
    config: getConfig('doorbell'),
    settings: DEFAULT_SETTINGS,
    recentEvents: [
      {
        category: 'doorbell',
        timestamp: '2026-12-24T10:00:00.000Z',
        alertStatus: 'delivered',
      },
    ],
    nowDate: now,
  });
  assert.equal(decision.shouldAlert, false);
  assert.equal(decision.alertStatus, 'suppressed_duplicate');
});

test('below-threshold and disabled category events are not delivered', () => {
  const lowConf = evaluateAlertDecision({
    category: 'vehicle_horn',
    confidence: 0.42,
    source: 'ai_gemini',
    config: getConfig('vehicle_horn'),
    settings: DEFAULT_SETTINGS,
    recentEvents: [],
  });
  assert.equal(lowConf.alertStatus, 'below_threshold');
  assert.equal(lowConf.shouldAlert, false);

  const disabledConfig = { ...getConfig('baby_crying')!, enabled: false };
  const disabledResult = evaluateAlertDecision({
    category: 'baby_crying',
    confidence: 0.95,
    source: 'ai_gemini',
    config: disabledConfig,
    settings: DEFAULT_SETTINGS,
    recentEvents: [],
  });
  assert.equal(disabledResult.alertStatus, 'category_disabled');
  assert.equal(disabledResult.shouldAlert, false);
});

test('selectActiveBannerAlert prioritises critical over newer medium alert', () => {
  const base: Omit<SoundEvent, 'id' | 'category' | 'priority' | 'timestamp'> = {
    rawLabel: 'test',
    confidence: 0.9,
    source: 'demo',
    modelName: 'demo',
    explanation: 'exp',
    recommendedAction: 'act',
    visualAlert: 'red_flash',
    ledColor: '#EF4444',
    hapticPattern: 'urgent_pulses',
    hapticLabel: 'Urgent',
    alertStatus: 'delivered',
    acknowledged: false,
  };

  const fire: SoundEvent = {
    ...base,
    id: '1',
    category: 'fire_alarm',
    priority: 'critical',
    timestamp: '2026-12-24T10:00:00.000Z',
  };
  const doorbell: SoundEvent = {
    ...base,
    id: '2',
    category: 'doorbell',
    priority: 'medium',
    timestamp: '2026-12-24T10:00:10.000Z',
  };

  assert.equal(selectActiveBannerAlert([doorbell, fire])?.id, '1');
  assert.equal(selectActiveBannerAlert([doorbell, { ...fire, acknowledged: true }])?.id, '2');
});

test('buildMqttPayload matches hardware contract and formatEventsCsv neutralizes formulas', () => {
  const payload = buildMqttPayload(
    {
      category: 'fire_alarm',
      priority: 'critical',
      confidence: 0.964,
      visualAlert: 'red_flash',
      hapticPattern: 'urgent_pulses',
      timestamp: '2026-12-24T10:00:00.000Z',
    },
    'soundhalo-pi-001'
  );
  assert.deepEqual(payload, {
    device_id: 'soundhalo-pi-001',
    sound: 'fire_alarm',
    priority: 'critical',
    confidence: 0.96,
    visual_alert: 'red_flash',
    haptic_pattern: 'urgent_pulses',
    timestamp: '2026-12-24T10:00:00.000Z',
  });

  const csv = formatEventsCsv([
    {
      id: 'evt-1',
      category: 'doorbell',
      rawLabel: '=CMD()',
      confidence: 0.88,
      priority: 'medium',
      source: 'demo',
      modelName: 'demo-simulator',
      explanation: 'test',
      recommendedAction: 'Check door',
      visualAlert: 'blue_pulse',
      ledColor: '#3B82F6',
      hapticPattern: 'two_short',
      hapticLabel: 'Two short vibrations',
      alertStatus: 'delivered',
      acknowledged: false,
      timestamp: '2026-12-24T10:00:00.000Z',
    },
  ]);
  assert.ok(csv.includes('"\'=CMD()"'));
});
