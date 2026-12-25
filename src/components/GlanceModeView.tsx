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
  const shown = activeEvent ?? latestEvent;
  const isCritical = shown?.priority === 'critical' && !shown.acknowledged;
  const activeProfile =
    ENVIRONMENT_PROFILES.find((p) => p.id === settings.activeProfile) ??
    ENVIRONMENT_PROFILES[0];
  const animateFlash = settings.visualFlashing && !settings.reducedMotionAlerts;
  const durationLabel = formatDurationLabel(shown?.durationMs);

  return (
    <div
      data-testid="glance-mode-view"
      className={
        standalone
          ? 'min-h-screen w-full flex flex-col justify-between bg-[#06090D] text-white p-6 sm:p-10'
          : 'rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-[#0B0F14] text-white min-h-[72vh] flex flex-col justify-between p-6 sm:p-10'
      }
    >
      {/* Top quiet utility bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-2.5">
          {wsConnected && (
            <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          )}
          <span className="text-slate-200 font-medium">
            Glance Mode · {activeProfile.label} profile
          </span>
          <span aria-hidden="true">·</span>
          <span>{micActive ? 'Mic listening' : 'Mic idle'}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleStandalone}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {standalone ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Back to dashboard
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Full screen
              </>
            )}
          </button>
          {!standalone && (
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              Exit
            </button>
          )}
        </div>
      </div>

      {/* Central watch-style halo */}
      <div className="flex-1 flex flex-col items-center justify-center text-center py-8 sm:py-12 gap-7">
        <div className="relative flex h-44 w-44 sm:h-56 sm:w-56 items-center justify-center">
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-full transition-colors duration-300 ${
              shown && !shown.acknowledged && animateFlash
                ? isCritical
                  ? 'animate-halo-urgent'
                  : 'animate-halo-slow'
                : ''
            }`}
            style={{
              border: `5px solid ${shown ? shown.ledColor : '#334155'}`,
              backgroundColor: shown
                ? `${shown.ledColor}${shown.acknowledged ? '14' : '28'}`
                : 'rgba(30, 41, 59, 0.35)',
              boxShadow:
                shown && !shown.acknowledged
                  ? `0 0 48px -6px ${shown.ledColor}99`
                  : 'none',
            }}
          />
          <span style={{ color: shown ? shown.ledColor : '#64748B' }} className="relative z-10">
            {shown ? (
              <SoundCategoryIcon
                category={shown.category}
                className="h-16 w-16 sm:h-20 sm:w-20"
              />
            ) : (
              <Vibrate className="h-14 w-14 opacity-50" aria-hidden="true" />
            )}
          </span>
        </div>

        {!shown ? (
          <div className="space-y-2 max-w-md">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              All quiet
            </h2>
            <p className="text-sm sm:text-base text-slate-400">
              High-contrast wearable view ready. New alerts appear here automatically over WebSocket.
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-w-xl">
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-sm text-slate-400">
              <span className={getPriorityMeta(shown.priority).textClass}>
                {getPriorityMeta(shown.priority).label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-medium text-white">
                {Math.round(shown.confidence * 100)}%
              </span>
              {shown.loudnessLevel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {getLoudnessLabel(shown.loudnessLevel)}
                    {typeof shown.loudnessDb === 'number'
                      ? ` (${shown.loudnessDb.toFixed(0)} dBFS)`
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
              {shown.source === 'demo' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-400">DEMO</span>
                </>
              )}
            </div>

            <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
              {getCategoryLabel(shown.category)}
            </h2>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
              {shown.recommendedAction}
            </p>

            <div className="w-56 mx-auto pt-2">
              <HapticPatternBars pattern={shown.hapticPattern} color={shown.ledColor} />
              <p className="mt-2 text-xs text-slate-400 tabular-nums">
                {shown.hapticLabel} · {formatRelativeTime(shown.timestamp)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom large touch-friendly controls */}
      {shown && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-slate-800/80">
          {!shown.acknowledged && (
            <button
              type="button"
              onClick={() => onAcknowledge(shown.id)}
              className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white cursor-pointer hover:opacity-90"
              style={{ backgroundColor: isCritical ? '#DC2626' : '#0891B2' }}
            >
              <Check className="h-4.5 w-4.5" aria-hidden="true" />
              Acknowledge
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              triggerBrowserVibration(
                getHapticVibrationArray(shown.hapticPattern, settings.hapticIntensity)
              )
            }
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-5 py-3 text-sm font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Vibrate className="h-4.5 w-4.5" aria-hidden="true" />
            Replay pulse
          </button>
          <button
            type="button"
            onClick={() => onFeedback(shown.id, 'confirmed')}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium cursor-pointer ${
              shown.userFeedback === 'confirmed'
                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <ThumbsUp className="h-4 w-4" aria-hidden="true" />
            Correct
          </button>
          <button
            type="button"
            onClick={() => onFeedback(shown.id, 'false_alarm')}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium cursor-pointer ${
              shown.userFeedback === 'false_alarm'
                ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                : 'border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <ThumbsDown className="h-4 w-4" aria-hidden="true" />
            False alarm
          </button>
        </div>
      )}
    </div>
  );
}
