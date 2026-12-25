import { useState } from 'react';
import {
  Check,
  Maximize2,
  Minimize2,
  ThumbsDown,
  ThumbsUp,
  Vibrate,
} from 'lucide-react';
import {
  ENVIRONMENT_PROFILES,
  formatDurationLabel,
  getCategoryLabel,
  getHapticVibrationArray,
  getLoudnessLabel,
} from '../shared/alertEngine';
import type {
  AppSettings,
  SoundEvent,
  UserFeedbackType,
} from '../shared/types';
import {
  HapticPatternBars,
  SoundCategoryIcon,
  getPriorityMeta,
  getSignalTone,
} from '../lib/soundVisuals';
import { formatRelativeTime, triggerBrowserVibration } from '../lib/audio';

interface GlanceModeViewProps {
  activeEvent: SoundEvent | null;
  latestEvent: SoundEvent | null;
  settings: AppSettings;
  wsConnected: boolean;
  micActive: boolean;
  standalone?: boolean;
  onAcknowledge: (id: string) => void;
  onFeedback: (id: string, feedback: UserFeedbackType) => void;
  onToggleStandalone: () => void;
  onExit: () => void;
}

export function GlanceModeView({
  activeEvent,
  latestEvent,
  settings,
  wsConnected,
  micActive,
  standalone = false,
  onAcknowledge,
  onFeedback,
  onToggleStandalone,
  onExit,
}: GlanceModeViewProps) {
  const [playKey, setPlayKey] = useState(0);
  const shown = activeEvent ?? latestEvent;
  const isCritical = shown?.priority === 'critical' && !shown.acknowledged;
  const activeProfile =
    ENVIRONMENT_PROFILES.find((p) => p.id === settings.activeProfile) ??
    ENVIRONMENT_PROFILES[0];
  const animateFlash = settings.visualFlashing && !settings.reducedMotionAlerts;
  const durationLabel = formatDurationLabel(shown?.durationMs);
  const needsAttention = Boolean(shown && !shown.acknowledged);
  const tone = shown ? getSignalTone(shown.ledColor) : '#45526A';
  const outlineButton =
    'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border px-4 text-base font-medium';
  const feedbackClass = (value: UserFeedbackType) =>
    shown?.userFeedback === value ? 'border-white bg-white/25' : 'border-white/50 hover:bg-white/15';

  const facts = shown
    ? [
        `${getPriorityMeta(shown.priority).label} priority`,
        `${Math.round(shown.confidence * 100)}% confidence`,
        shown.loudnessLevel ? getLoudnessLabel(shown.loudnessLevel) : null,
        durationLabel,
        formatRelativeTime(shown.timestamp),
        shown.source === 'demo' ? 'Demo' : null,
      ].filter(Boolean)
    : [];

  return (
    <div
      data-testid="glance-mode-view"
      className={`on-signal flex flex-col justify-between gap-8 p-5 text-white transition-colors duration-300 motion-reduce:transition-none sm:p-8 ${
        standalone ? 'min-h-dvh w-full' : 'min-h-[72vh] rounded-xl'
      }`}
      style={{ backgroundColor: needsAttention ? tone : '#101B33' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm font-medium">
        <p>
          {activeProfile.label} profile, {micActive ? 'listening' : 'microphone off'}
          {!wsConnected && ', reconnecting'}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleStandalone}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-white/50 px-3.5 hover:bg-white/15"
          >
            {standalone ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
            {standalone ? 'Back to dashboard' : 'Full screen'}
          </button>
          {!standalone && (
            <button
              type="button"
              onClick={onExit}
              className="min-h-10 cursor-pointer rounded-lg px-3 hover:bg-white/15"
            >
              Exit
            </button>
          )}
        </div>
      </div>

      {!shown ? (
        <div className="max-w-xl">
          <h1 className="text-[clamp(3.5rem,14vw,9rem)] font-bold leading-[0.95] tracking-[-0.035em]">
            All quiet
          </h1>
          <p className="mt-4 text-xl">New alerts appear here automatically.</p>
        </div>
      ) : (
        <div role={isCritical ? 'alert' : 'status'} className="flex flex-col gap-6">
          <span
            className="relative flex h-28 w-28 items-center justify-center rounded-full sm:h-36 sm:w-36"
            style={{ backgroundColor: needsAttention ? 'rgba(0,0,0,0.16)' : tone }}
          >
            {needsAttention && (
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-full border-[6px] border-white/80 ${
                  animateFlash ? (isCritical ? 'animate-halo-urgent' : 'animate-halo-slow') : ''
                }`}
              />
            )}
            <SoundCategoryIcon category={shown.category} className="h-14 w-14 sm:h-18 sm:w-18" />
          </span>
          <h1 className="text-[clamp(3.25rem,13vw,9rem)] font-bold leading-[0.92] tracking-[-0.035em]">
            {getCategoryLabel(shown.category)}
          </h1>
          <p className="max-w-3xl text-xl leading-snug sm:text-2xl">{shown.recommendedAction}</p>
          <div className="w-64 max-w-full">
            <HapticPatternBars pattern={shown.hapticPattern} color="#FFFFFF" playKey={playKey} />
            <p className="mt-2 text-base">{shown.hapticLabel}</p>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-base tabular-nums">
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
      )}

      {shown && (
        <div className="flex flex-wrap items-center gap-2.5">
          {!shown.acknowledged && (
            <button
              type="button"
              onClick={() => onAcknowledge(shown.id)}
              className="inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-white px-8 text-lg font-semibold text-slate-900 hover:bg-slate-100 sm:w-auto"
            >
              <Check className="h-5 w-5" aria-hidden="true" />
              Acknowledge
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPlayKey((k) => k + 1);
              triggerBrowserVibration(
                getHapticVibrationArray(shown.hapticPattern, settings.hapticIntensity)
              );
            }}
            className={`${outlineButton} border-white/50 hover:bg-white/15`}
          >
            <Vibrate className="h-5 w-5" aria-hidden="true" />
            Replay
          </button>
          <button
            type="button"
            aria-pressed={shown.userFeedback === 'confirmed'}
            onClick={() => onFeedback(shown.id, 'confirmed')}
            className={`${outlineButton} ${feedbackClass('confirmed')}`}
          >
            <ThumbsUp className="h-5 w-5" aria-hidden="true" />
            Correct
          </button>
          <button
            type="button"
            aria-pressed={shown.userFeedback === 'false_alarm'}
            onClick={() => onFeedback(shown.id, 'false_alarm')}
            className={`${outlineButton} ${feedbackClass('false_alarm')}`}
          >
            <ThumbsDown className="h-5 w-5" aria-hidden="true" />
            False alarm
          </button>
        </div>
      )}
    </div>
  );
}
