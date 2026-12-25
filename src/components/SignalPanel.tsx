import { useState } from 'react';
import { Check, ThumbsDown, ThumbsUp, Vibrate } from 'lucide-react';
import {
  getAlertStatusLabel,
  getCategoryLabel,
  getHapticVibrationArray,
  getLoudnessLabel,
} from '../shared/alertEngine';
import type { AppSettings, SoundEvent, UserFeedbackType } from '../shared/types';
import {
  HapticPatternBars,
  SoundCategoryIcon,
  getPriorityMeta,
  getSignalTone,
} from '../lib/soundVisuals';
import { formatRelativeTime, triggerBrowserVibration } from '../lib/audio';

interface SignalPanelProps {
  event: SoundEvent | null;
  settings: AppSettings;
  onAcknowledge: (id: string) => void;
  onFeedback: (id: string, feedback: UserFeedbackType) => void;
}

/**
 * The main alert surface. An alert that still needs attention fills the whole
 * panel with its sound colour; once acknowledged only the side block keeps it.
 */
export function SignalPanel({ event, settings, onAcknowledge, onFeedback }: SignalPanelProps) {
  const [playKey, setPlayKey] = useState(0);

  if (!event) {
    return (
      <section className="rounded-xl border border-line bg-card px-6 py-12 sm:px-10">
        <h2 className="text-4xl font-bold sm:text-5xl">All quiet</h2>
        <p className="mt-3 max-w-xl text-lg text-slate-600 dark:text-slate-300">
          No sounds logged yet. Start listening, or try a demo alert in Live Detection.
        </p>
      </section>
    );
  }

  const tone = getSignalTone(event.ledColor);
  const isCritical = event.priority === 'critical';
  const needsAttention = !event.acknowledged && event.alertStatus === 'delivered';
  const pulse = needsAttention && settings.visualFlashing && !settings.reducedMotionAlerts;

  const facts = [
    `${getPriorityMeta(event.priority).label} priority`,
    formatRelativeTime(event.timestamp),
    `${Math.round(event.confidence * 100)}% confidence`,
    event.loudnessLevel ? getLoudnessLabel(event.loudnessLevel) : null,
  ].filter(Boolean);

  const quietButton = needsAttention
    ? 'border-white/60 hover:bg-white/15'
    : 'border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';
  const feedbackClass = (value: UserFeedbackType) =>
    event.userFeedback === value
      ? needsAttention
        ? 'border-white bg-white/25'
        : 'border-brand-500 bg-brand-500/12 text-brand-700 dark:text-brand-300'
      : quietButton;

  return (
    <section
      role={needsAttention ? (isCritical ? 'alert' : 'status') : undefined}
      data-testid="active-alert-banner"
      className={`flex flex-col overflow-hidden rounded-xl border md:flex-row ${
        needsAttention ? 'on-signal border-transparent text-white' : 'border-line bg-card'
      }`}
      style={needsAttention ? { backgroundColor: tone } : undefined}
    >
      <div
        className="on-signal flex items-center gap-5 px-6 py-5 text-white md:w-64 md:shrink-0 md:flex-col md:items-start md:justify-between md:p-8 lg:w-72"
        style={{ backgroundColor: needsAttention ? 'rgba(0,0,0,0.14)' : tone }}
      >
        <span className="relative flex h-16 w-16 shrink-0 items-center justify-center md:h-28 md:w-28">
          {pulse && (
            <span
              aria-hidden="true"
              className={`absolute -inset-1 rounded-full border-4 border-white/70 md:inset-0 ${
                isCritical ? 'animate-halo-urgent' : 'animate-halo-slow'
              }`}
            />
          )}
          <SoundCategoryIcon
            category={event.category}
            className={pulse ? 'h-9 w-9 md:h-14 md:w-14' : 'h-14 w-14 md:-ml-7 md:h-24 md:w-24'}
          />
        </span>
        <div className="min-w-0 flex-1 md:w-full md:flex-none">
          <HapticPatternBars pattern={event.hapticPattern} color="#FFFFFF" playKey={playKey} />
          <p className="mt-2 text-sm font-medium">{event.hapticLabel}</p>
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-4 p-6 md:p-8 lg:p-10">
        <ul
          className={`flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium tabular-nums ${
            needsAttention ? '' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
          {event.source === 'demo' && (
            <li
              className={`rounded px-1.5 ${
                needsAttention
                  ? 'bg-white/20'
                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
              }`}
            >
              Demo
            </li>
          )}
        </ul>
        <h2 className="text-[clamp(2.5rem,6.2vw,5rem)] font-bold leading-[0.98] tracking-[-0.03em]">
          {getCategoryLabel(event.category)}
        </h2>
        <p className="max-w-2xl text-lg leading-snug">{event.recommendedAction}</p>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {event.acknowledged ? (
            <span className="inline-flex min-h-11 items-center gap-2 pr-3 text-sm font-medium text-slate-600 dark:text-slate-300">
              <Check className="h-4 w-4" aria-hidden="true" />
              {event.alertStatus === 'delivered'
                ? 'Acknowledged'
                : getAlertStatusLabel(event.alertStatus)}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onAcknowledge(event.id)}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-5 text-base font-semibold ${
                needsAttention
                  ? 'bg-white text-slate-900 hover:bg-slate-100'
                  : 'bg-brand-500 text-white hover:bg-brand-600'
              }`}
            >
              <Check className="h-4.5 w-4.5" aria-hidden="true" />
              Acknowledge
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPlayKey((k) => k + 1);
              triggerBrowserVibration(
                getHapticVibrationArray(event.hapticPattern, settings.hapticIntensity)
              );
            }}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium ${quietButton}`}
          >
            <Vibrate className="h-4 w-4" aria-hidden="true" />
            Replay vibration
          </button>
          <button
            type="button"
            aria-pressed={event.userFeedback === 'confirmed'}
            onClick={() => onFeedback(event.id, 'confirmed')}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium ${feedbackClass('confirmed')}`}
          >
            <ThumbsUp className="h-4 w-4" aria-hidden="true" />
            Correct
          </button>
          <button
            type="button"
            aria-pressed={event.userFeedback === 'false_alarm'}
            onClick={() => onFeedback(event.id, 'false_alarm')}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium ${feedbackClass('false_alarm')}`}
          >
            <ThumbsDown className="h-4 w-4" aria-hidden="true" />
            False alarm
          </button>
        </div>
      </div>
    </section>
  );
}
