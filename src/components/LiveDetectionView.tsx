import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FlaskConical,
  Mic,
  MicOff,
  Pause,
  Square,
  ThumbsDown,
  ThumbsUp,
  Upload,
  Vibrate,
} from 'lucide-react';
import {
  SOUND_CATEGORIES,
  formatDurationLabel,
  getCategoryLabel,
  getHapticVibrationArray,
  getLoudnessLabel,
  getSourceLabel,
} from '../shared/alertEngine';
import type {
  AppSettings,
  SoundCategoryId,
  SoundEvent,
  SystemStatusResponse,
  UserFeedbackType,
} from '../shared/types';
import {
  CATEGORY_COLOR_HEX,
  HapticPatternBars,
  SoundCategoryIcon,
  getPriorityMeta,
} from '../lib/soundVisuals';
import { formatTimestamp, triggerBrowserVibration } from '../lib/audio';

interface LiveDetectionViewProps {
  status: SystemStatusResponse | null;
  settings: AppSettings;
  micActive: boolean;
  micPaused: boolean;
  micPermission: 'prompt' | 'granted' | 'denied';
  micLevel: number;
  micError: string | null;
  analyserNode: AnalyserNode | null;
  isClassifying: boolean;
  lastError: string | null;
  latestEvent: SoundEvent | null;
  onStartMic: () => void;
  onPauseMic: () => void;
  onStopMic: () => void;
  onUploadAudio: (file: File) => void;
  onTriggerDemo: (category: Exclude<SoundCategoryId, 'unknown'>) => void;
  onFeedback: (id: string, feedback: UserFeedbackType, correctedCategory?: SoundCategoryId) => void;
}

export function LiveDetectionView({
  status,
  settings,
  micActive,
  micPaused,
  micPermission,
  micLevel,
  micError,
  analyserNode,
  isClassifying,
  lastError,
  latestEvent,
  onStartMic,
  onPauseMic,
  onStopMic,
  onUploadAudio,
  onTriggerDemo,
  onFeedback,
}: LiveDetectionViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [demoBusy, setDemoBusy] = useState<string | null>(null);
  const [relabelTarget, setRelabelTarget] = useState<string>('doorbell');

  // Real-time Web Audio waveform renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const dataArray = analyserNode ? new Uint8Array(analyserNode.fftSize) : null;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      // Subtle center baseline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      if (analyserNode && dataArray && micActive) {
        analyserNode.getByteTimeDomainData(dataArray);
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 2.25;
        ctx.beginPath();

        const sliceWidth = width / dataArray.length;
        let x = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = dataArray[i] / 128.0;
          const y = (v * height) / 2;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.lineTo(width, height / 2);
        ctx.stroke();
      } else {
        // Gentle idle flatline wave marker (honest: not fabricating live audio)
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, height / 2);
        ctx.lineTo(width, height / 2);
        ctx.stroke();
      }

      if (micActive) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [analyserNode, micActive]);

  const handleDemoClick = async (cat: Exclude<SoundCategoryId, 'unknown'>) => {
    setDemoBusy(cat);
    try {
      await onTriggerDemo(cat);
    } finally {
      setDemoBusy(null);
    }
  };

  const modelReady = status?.inference.available ?? false;

  return (
    <div className="space-y-8">
      {/* Main microphone & waveform workspace */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Microphone audio capture
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Capture short audio windows locally using Web Audio API. Audio is never saved or stored by default.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!micActive ? (
              <button
                type="button"
                onClick={onStartMic}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                {micPaused ? 'Resume' : 'Start Listening'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onPauseMic}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 text-sm font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pause className="h-4 w-4" aria-hidden="true" />
                Pause
              </button>
            )}

            {(micActive || micPaused) && (
              <button
                type="button"
                onClick={onStopMic}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Stop
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isClassifying}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Classify audio file
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadAudio(file);
                e.currentTarget.value = '';
              }}
            />
          </div>
        </div>

        {/* Waveform canvas */}
        <div className="rounded-xl bg-slate-950/95 border border-slate-800 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-3">
            <span className="inline-flex items-center gap-2">
              {micActive ? (
                <Mic className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <MicOff className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              )}
              <span>
                {micActive
                  ? 'Microphone active'
                  : micPaused
                    ? 'Listening paused'
                    : micPermission === 'denied'
                      ? 'Microphone permission denied'
                      : 'Microphone idle'}
              </span>
            </span>
            <span className="tabular-nums font-mono">
              Input level: {Math.round(micLevel * 100)}%
            </span>
          </div>

          <canvas
            ref={canvasRef}
            width={920}
            height={140}
            data-testid="waveform-canvas"
            className="w-full h-32 block"
            aria-label="Live microphone audio waveform visualization"
          />

          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-cyan-400 transition-[width] duration-75"
              style={{ width: `${Math.min(100, Math.round(micLevel * 100))}%` }}
            />
          </div>
        </div>

        {/* Honest AI Model status notice */}
        <div
          className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${
            modelReady
              ? 'border-cyan-500/25 bg-cyan-500/8 text-cyan-800 dark:text-cyan-200'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
          }`}
        >
          <AlertCircle className="h-4.5 w-4.5 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              AI classifier status: {status?.inference.statusLabel ?? 'Checking...'}
              {status?.inference.modelName ? ` · ${status.inference.modelName}` : ''}
            </p>
            <p className="text-xs opacity-90">
              {status?.inference.message ??
                'Checking local Python YAMNet and server-side Gemini audio availability.'}
            </p>
          </div>
        </div>

        {(micError || lastError) && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
          >
            {micError || lastError}
          </div>
        )}
      </section>

      {/* Latest Detection Result Card + Demo Testing Mode side by side */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Detection Result Card */}
        <section className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-3">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Latest detection result
            </h3>
            {isClassifying && (
              <span className="text-xs font-medium text-cyan-600 dark:text-cyan-400">
                Analysing audio clip...
              </span>
            )}
          </div>

          {!latestEvent ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No sound detected yet in this session
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Start listening with an available AI model, upload a short audio recording, or trigger a clearly labeled Demo Mode event on the right.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <span
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: `${latestEvent.ledColor}20`,
                      color: latestEvent.ledColor,
                      border: `1px solid ${latestEvent.ledColor}55`,
                    }}
                  >
                    <SoundCategoryIcon category={latestEvent.category} className="h-7 w-7" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold ${getPriorityMeta(latestEvent.priority).textClass}`}>
                        {getPriorityMeta(latestEvent.priority).label} priority
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatTimestamp(latestEvent.timestamp)}
                      </span>
                      {latestEvent.source === 'demo' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-600 dark:text-amber-400">
                            DEMO MODE
                          </span>
                        </>
                      )}
                    </div>
                    <h4 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {getCategoryLabel(latestEvent.category)}
                    </h4>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Confidence</p>
                  <p className="font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {Math.round(latestEvent.confidence * 100)}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800/70">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Explanation
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-200 mt-1">
                    {latestEvent.explanation}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Recommended action
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white mt-1">
                    {latestEvent.recommendedAction}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800/70">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Visual & model source
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: latestEvent.ledColor }}
                      aria-hidden="true"
                    />
                    {latestEvent.visualAlert.replace(/_/g, ' ')}
                    <span aria-hidden="true" className="text-slate-400">·</span>
                    {getSourceLabel(latestEvent.source)}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                      Haptic: {latestEvent.hapticLabel}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        triggerBrowserVibration(
                          getHapticVibrationArray(
                            latestEvent.hapticPattern,
                            settings.hapticIntensity
                          )
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Vibrate className="h-3.5 w-3.5" aria-hidden="true" />
                      Preview
                    </button>
                  </div>
                  <HapticPatternBars
                    pattern={latestEvent.hapticPattern}
                    color={latestEvent.ledColor}
                  />
                </div>
              </div>

              {/* Acoustic context & measured latency */}
              <div className="grid grid-cols-3 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800/70">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Loudness
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {latestEvent.loudnessLevel
                      ? getLoudnessLabel(latestEvent.loudnessLevel)
                      : 'Not measured'}
                    {typeof latestEvent.loudnessDb === 'number' && (
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {' '}({latestEvent.loudnessDb.toFixed(0)} dBFS)
                      </span>
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Duration
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {formatDurationLabel(latestEvent.durationMs) ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Inference latency
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {typeof latestEvent.latencyMs === 'number'
                      ? `${Math.round(latestEvent.latencyMs)} ms`
                      : latestEvent.source === 'demo'
                        ? 'N/A (Demo)'
                        : '—'}
                  </p>
                </div>
              </div>

              {/* Human-in-the-loop feedback */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800/70">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                    Was this accurate?
                  </span>
                  <button
                    type="button"
                    onClick={() => onFeedback(latestEvent.id, 'confirmed')}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      latestEvent.userFeedback === 'confirmed'
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Correct
                  </button>
                  <button
                    type="button"
                    onClick={() => onFeedback(latestEvent.id, 'false_alarm')}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      latestEvent.userFeedback === 'false_alarm'
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                    False alarm
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Relabel detected sound"
                    value={relabelTarget}
                    onChange={(e) => setRelabelTarget(e.target.value)}
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200"
                  >
                    {SOUND_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {getCategoryLabel(cat)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      onFeedback(
                        latestEvent.id,
                        'relabelled',
                        relabelTarget as SoundCategoryId
                      )
                    }
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                      latestEvent.userFeedback === 'relabelled'
                        ? 'border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Relabel
                  </button>
                </div>
              </div>

              {latestEvent.suppressionReason && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3.5 py-2">
                  Alert rule note: {latestEvent.suppressionReason}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Clearly labeled DEMO MODE Testing Panel */}
        <section
          aria-label="Demonstration mode simulator"
          className="xl:col-span-5 rounded-xl border border-amber-500/30 bg-white dark:bg-[#111820] p-6 space-y-5"
        >
          <div className="space-y-1 border-b border-slate-200 dark:border-slate-800/80 pb-3">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <FlaskConical className="h-4.5 w-4.5" aria-hidden="true" />
              <span className="text-xs font-bold tracking-wide">DEMO MODE · SIMULATED EVENTS</span>
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Test alert pipeline without audio hardware
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Events triggered here are permanently labeled as demonstrations and never reported as live AI predictions.
            </p>
          </div>

          <div className="space-y-2.5">
            {SOUND_CATEGORIES.map((cat) => {
              const color = CATEGORY_COLOR_HEX[cat];
              const isEmergency = cat === 'fire_alarm';
              return (
                <button
                  key={cat}
                  type="button"
                  disabled={demoBusy !== null}
                  onClick={() => handleDemoClick(cat)}
                  className="w-full flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${color}20`, color }}
                    >
                      <SoundCategoryIcon category={cat} className="h-4.5 w-4.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">
                        Simulate {getCategoryLabel(cat).toLowerCase()}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        {isEmergency ? 'Critical priority · overrides quiet hours' : 'Demo trigger'}
                      </span>
                    </span>
                  </span>
                  <span className="text-xs font-medium text-cyan-700 dark:text-cyan-400 shrink-0 whitespace-nowrap">
                    {demoBusy === cat ? 'Triggering...' : 'Trigger'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
