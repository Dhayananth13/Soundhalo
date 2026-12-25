import { Check, Vibrate } from 'lucide-react';
import { useState } from 'react';
import { getCategoryLabel, getHapticVibrationArray } from '../shared/alertEngine';
import type { AppSettings, SoundEvent } from '../shared/types';
import { HapticPatternBars, SoundCategoryIcon, getSignalTone } from '../lib/soundVisuals';
import { formatRelativeTime, triggerBrowserVibration } from '../lib/audio';

interface ActiveAlertBannerProps {
  event: SoundEvent;
  settings: AppSettings;
  onAcknowledge: (id: string) => void;
}

/** Compact alert shown above every section except Overview and Glance. */
export function ActiveAlertBanner({ event, settings, onAcknowledge }: ActiveAlertBannerProps) {
  const [playKey, setPlayKey] = useState(0);
  const isCritical = event.priority === 'critical';
  const animate = settings.visualFlashing && !settings.reducedMotionAlerts;

  return (
    <section
      role={isCritical ? 'alert' : 'status'}
      data-testid="active-alert-banner"
      className="on-signal flex flex-col gap-4 rounded-xl p-5 text-white md:flex-row md:items-center"
      style={{ backgroundColor: getSignalTone(event.ledColor) }}
    >
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center">
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-full border-3 border-white/70 ${
              animate ? (isCritical ? 'animate-halo-urgent' : 'animate-halo-slow') : ''
            }`}
          />
          <SoundCategoryIcon category={event.category} className="h-7 w-7" />
        </span>
        <div className="min-w-0">
          <h2 className="text-2xl font-bold">
            {getCategoryLabel(event.category)}
            {event.source === 'demo' && (
              <span className="ml-2.5 rounded bg-white/20 px-1.5 py-0.5 align-middle text-xs font-medium tracking-normal">
                Demo
              </span>
            )}
          </h2>
          <p className="mt-0.5 text-base">{event.recommendedAction}</p>
          <p className="mt-1 text-sm tabular-nums">
            {formatRelativeTime(event.timestamp)}, {Math.round(event.confidence * 100)}% confidence
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="hidden w-28 xl:block">
          <HapticPatternBars pattern={event.hapticPattern} color="#FFFFFF" compact playKey={playKey} />
        </div>
        <button
          type="button"
          onClick={() => {
            setPlayKey((k) => k + 1);
            triggerBrowserVibration(
              getHapticVibrationArray(event.hapticPattern, settings.hapticIntensity)
            );
          }}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-white/60 px-4 text-sm font-medium hover:bg-white/15"
        >
          <Vibrate className="h-4 w-4" aria-hidden="true" />
          Replay
        </button>
        <button
          type="button"
          onClick={() => onAcknowledge(event.id)}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-slate-900 hover:bg-slate-100"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          Acknowledge
        </button>
      </div>
    </section>
  );
}
