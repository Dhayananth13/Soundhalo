import { Check, Vibrate, AlertTriangle, ThumbsUp, ThumbsDown } from 'lucide-react';
import {
  formatDurationLabel,
  getCategoryLabel,
  getHapticVibrationArray,
  getLoudnessLabel,
  getSourceLabel,
} from '../shared/alertEngine';
import type { AppSettings, SoundEvent, UserFeedbackType } from '../shared/types';
import {
  HapticPatternBars,
  SoundCategoryIcon,
  getPriorityMeta,
} from '../lib/soundVisuals';
import { formatTimestamp, triggerBrowserVibration } from '../lib/audio';

interface ActiveAlertBannerProps {
  event: SoundEvent;
  settings: AppSettings;
  onAcknowledge: (id: string) => void;
  onFeedback?: (id: string, feedback: UserFeedbackType) => void;
}

export function ActiveAlertBanner({
  event,
  settings,
  onAcknowledge,
  onFeedback,
}: ActiveAlertBannerProps) {
  const priorityMeta = getPriorityMeta(event.priority);
  const isCritical = event.priority === 'critical';
  const animateFlash = settings.visualFlashing && !settings.reducedMotionAlerts;
  const durationLabel = formatDurationLabel(event.durationMs);

  const handleTestVibrate = () => {
    triggerBrowserVibration(
      getHapticVibrationArray(event.hapticPattern, settings.hapticIntensity)
    );
  };

  return (
    <section
      role={isCritical ? 'alert' : 'status'}
      aria-live={isCritical ? 'assertive' : 'polite'}
      data-testid="active-alert-banner"
      className="relative overflow-hidden rounded-xl border p-5 sm:p-6 transition-colors duration-200 bg-white dark:bg-[#111820]"
      style={{
        borderColor: `${event.ledColor}66`,
        boxShadow: isCritical
          ? `0 0 0 1px ${event.ledColor}40, 0 12px 32px -12px ${event.ledColor}55`
          : `0 10px 24px -14px ${event.ledColor}35`,
      }}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <span
              aria-hidden="true"
              className={`absolute inset-0 rounded-full ${
                animateFlash
                  ? isCritical
                    ? 'animate-halo-urgent'
                    : 'animate-halo-slow'
                  : ''
              }`}
              style={{
                backgroundColor: `${event.ledColor}26`,
                border: `2px solid ${event.ledColor}`,
              }}
            />
            <span style={{ color: event.ledColor }} className="relative z-10">
              {isCritical ? (
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              ) : (
                <SoundCategoryIcon category={event.category} className="h-6 w-6" />
              )}
            </span>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-400">
              <span className={priorityMeta.textClass}>
                {priorityMeta.label} priority
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {Math.round(event.confidence * 100)}% confidence
              </span>
              {event.loudnessLevel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {getLoudnessLabel(event.loudnessLevel)}
                    {typeof event.loudnessDb === 'number'
                      ? ` (${event.loudnessDb.toFixed(0)} dBFS)`
                      : ''}
                  </span>
                </>
              )}
              {durationLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{durationLabel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatTimestamp(event.timestamp)}</span>
              {event.source === 'demo' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                    DEMO MODE
                  </span>
                </>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {getCategoryLabel(event.category)} detected
            </h2>

            <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-200 max-w-2xl">
              {event.recommendedAction}
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-slate-600 dark:text-slate-400">
              <span>Source: {getSourceLabel(event.source)}</span>
              <span aria-hidden="true">·</span>
              <span>
                Haptic cue: {event.hapticLabel}
                {typeof event.latencyMs === 'number' ? ` · ${event.latencyMs} ms` : ''}
              </span>
              <div className="w-28">
                <HapticPatternBars
                  pattern={event.hapticPattern}
                  color={event.ledColor}
                  compact
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onFeedback && (
            <>
              <button
                type="button"
                aria-label="Mark alert as correct"
                onClick={() => onFeedback(event.id, 'confirmed')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  event.userFeedback === 'confirmed'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                Correct
              </button>
              <button
                type="button"
                aria-label="Mark alert as false alarm"
                onClick={() => onFeedback(event.id, 'false_alarm')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  event.userFeedback === 'false_alarm'
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                False alarm
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleTestVibrate}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Vibrate className="h-4 w-4" aria-hidden="true" />
            Feel vibration
          </button>
          <button
            type="button"
            onClick={() => onAcknowledge(event.id)}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
            style={{ backgroundColor: isCritical ? '#DC2626' : '#0891B2' }}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Acknowledge
          </button>
        </div>
      </div>
    </section>
  );
}
