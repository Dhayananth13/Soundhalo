import { useState } from 'react';
import { Check, Ear, ThumbsDown, ThumbsUp, Vibrate } from 'lucide-react';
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
import { HaloDial } from './HaloDial';
import { SlideToAcknowledge } from './SlideToAcknowledge';

interface SignalPanelProps {
  event: SoundEvent | null;
  settings: AppSettings;
  onAcknowledge: (id: string) => void;
  onFeedback: (id: string, feedback: UserFeedbackType) => void;
}

/**
 * The main alert surface. An alert that still needs attention floods the whole
 * panel with its sound colour; once acknowledged only the ring keeps it.
 */
export function SignalPanel({ event, settings, onAcknowledge, onFeedback }: SignalPanelProps) {
  const [playKey, setPlayKey] = useState(0);

  if (!event) {
    return (
      <section className="flex flex-col items-center gap-8 rounded-xl border border-line bg-card p-6 sm:flex-row sm:p-8">
        <HaloDial color="#7FA98B" value={0} className="w-56 lg:w-72">
          <Ear className="h-14 w-14" aria-hidden="true" />
        </HaloDial>
        <div>
          <h2 className="text-4xl font-semibold sm:text-5xl">All quiet</h2>
          <p className="mt-3 max-w-md text-lg text-slate-600 dark:text-slate-300">
            No sounds logged yet. Start listening, or try a demo alert in Live.
          </p>
        </div>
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
    event.loudnessLevel ? getLoudnessLabel(event.loudnessLevel) : null,
    event.source === 'demo' ? 'Demo' : null,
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

  const dialPulse = !needsAttention ? 'none' : !pulse ? 'steady' : isCritical ? 'urgent' : 'slow';
  // On the full-colour surface the ring turns white so it never blends in.
  const ringColor = needsAttention ? '#FFFFFF' : event.ledColor;

  return (
    <section
      role={needsAttention ? (isCritical ? 'alert' : 'status') : undefined}
      data-testid="active-alert-banner"
      className={`flex h-full flex-col items-center gap-4 sm:gap-6 rounded-xl border p-5 sm:p-7 md:flex-row md:gap-8 ${
        needsAttention ? 'on-signal border-white/15 text-white' : 'border-line bg-card'
      }`}
      style={
        needsAttention
          ? {
              background: `radial-gradient(circle at 22% 45%, ${tone}, color-mix(in srgb, ${tone} 72%, #0f1210) 78%)`,
            }
          : undefined
      }
    >
      <HaloDial
        color={ringColor}
        value={event.confidence}
        pulse={dialPulse}
        className={`${needsAttention ? 'w-40' : 'w-60'} sm:w-64 lg:w-72 xl:w-80`}
      >
        <SoundCategoryIcon category={event.category} className="h-[46%] w-[46%]" />
        <span className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">
          {Math.round(event.confidence * 100)}%
          <span className="sr-only"> confidence</span>
        </span>
      </HaloDial>

      <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
        <ul
          className={`flex flex-wrap gap-2 text-sm font-medium tabular-nums ${
            needsAttention ? '' : 'text-slate-700 dark:text-slate-200'
          }`}
        >
          {facts.map((fact) => (
            <li
              key={fact}
              className={`rounded-full border px-3 py-1 ${needsAttention ? 'border-white/35' : 'border-line'}`}
            >
              {fact}
            </li>
          ))}
        </ul>
        <h2 className="text-[clamp(2.5rem,4.6vw,4rem)] font-semibold leading-[1] tracking-[-0.025em]">
          {getCategoryLabel(event.category)}
        </h2>
        <p className="max-w-xl text-lg leading-snug">{event.recommendedAction}</p>

        {needsAttention ? (
          <SlideToAcknowledge tone={tone} onConfirm={() => onAcknowledge(event.id)} />
        ) : (
          <p className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Check className="h-4 w-4" aria-hidden="true" />
            {event.alertStatus === 'delivered'
              ? 'Acknowledged'
              : getAlertStatusLabel(event.alertStatus)}
          </p>
        )}

        <div className="w-full max-w-xs">
          <HapticPatternBars
            pattern={event.hapticPattern}
            color={needsAttention ? '#FFFFFF' : event.ledColor}
            playKey={playKey}
          />
          <p className="mt-1.5 text-sm">{event.hapticLabel}</p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {[
            {
              label: 'Replay',
              icon: Vibrate,
              pressed: undefined,
              cls: quietButton,
              run: () => {
                setPlayKey((k) => k + 1);
                triggerBrowserVibration(
                  getHapticVibrationArray(event.hapticPattern, settings.hapticIntensity)
                );
              },
            },
            {
              label: 'Correct',
              icon: ThumbsUp,
              pressed: event.userFeedback === 'confirmed',
              cls: feedbackClass('confirmed'),
              run: () => onFeedback(event.id, 'confirmed'),
            },
            {
              label: 'False alarm',
              icon: ThumbsDown,
              pressed: event.userFeedback === 'false_alarm',
              cls: feedbackClass('false_alarm'),
              run: () => onFeedback(event.id, 'false_alarm'),
            },
          ].map(({ label, icon: Icon, pressed, cls, run }) => (
            <button
              key={label}
              type="button"
              aria-pressed={pressed}
              onClick={run}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium ${cls}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
