import { useEffect, useMemo, useState } from 'react';
import { Play, Save, Shuffle, Vibrate } from 'lucide-react';
import {
  HAPTIC_PATTERNS,
  computeFeedbackStats,
  getCategoryLabel,
  getHapticVibrationArray,
} from '../shared/alertEngine';
import type {
  AlertConfig,
  AlertPriority,
  AppSettings,
  HapticMode,
  HapticPatternId,
  SoundCategoryId,
  SoundEvent,
} from '../shared/types';
import {
  HapticPatternBars,
  SoundCategoryIcon,
  getPriorityMeta,
} from '../lib/soundVisuals';
import { triggerBrowserVibration } from '../lib/audio';

interface AlertIntelligenceViewProps {
  configs: AlertConfig[];
  settings: AppSettings;
  events: SoundEvent[];
  onSaveConfigs: (next: AlertConfig[]) => Promise<void>;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onTestAlert: (category: Exclude<SoundCategoryId, 'unknown'>) => Promise<void>;
}

const LED_PRESETS = [
  { hex: '#3B82F6', name: 'Blue' },
  { hex: '#F97316', name: 'Orange' },
  { hex: '#EF4444', name: 'Red' },
  { hex: '#F59E0B', name: 'Amber' },
  { hex: '#8B5CF6', name: 'Purple' },
  { hex: '#06B6D4', name: 'Cyan' },
  { hex: '#22C55E', name: 'Green' },
];

export function AlertIntelligenceView({
  configs,
  settings,
  events,
  onSaveConfigs,
  onSaveSettings,
  onTestAlert,
}: AlertIntelligenceViewProps) {
  const [draft, setDraft] = useState<AlertConfig[]>(configs);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [simCategory, setSimCategory] = useState<Exclude<SoundCategoryId, 'unknown'>>('doorbell');
  const [simActive, setSimActive] = useState(false);

  // Haptic Pattern Practice quiz state
  const [quizTarget, setQuizTarget] = useState<Exclude<SoundCategoryId, 'unknown'>>('doorbell');
  const [quizGuess, setQuizGuess] = useState<Exclude<SoundCategoryId, 'unknown'> | null>(null);
  const [quizStreak, setQuizStreak] = useState(0);
  const [quizBest, setQuizBest] = useState(0);
  const [quizPulseKey, setQuizPulseKey] = useState(0);

  const feedbackStats = useMemo(() => computeFeedbackStats(events), [events]);
  const totalReviewed = useMemo(
    () => feedbackStats.reduce((sum, s) => sum + s.totalReviewed, 0),
    [feedbackStats]
  );

  useEffect(() => {
    setDraft(configs);
  }, [configs]);

  const handleHapticModeChange = async (mode: HapticMode) => {
    if (settings.hapticMode === mode) return;
    await onSaveSettings({ ...settings, hapticMode: mode });
  };

  const playQuizPattern = (targetCfg?: AlertConfig) => {
    const cfg = targetCfg ?? draft.find((c) => c.category === quizTarget) ?? draft[0];
    if (!cfg) return;
    setQuizPulseKey((k) => k + 1);
    triggerBrowserVibration(
      getHapticVibrationArray(cfg.hapticPattern, settings.hapticIntensity)
    );
  };

  const startNextQuizRound = () => {
    const pool = draft.filter((c) => c.category !== quizTarget);
    const nextCfg = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : draft[0];
    if (!nextCfg) return;
    setQuizTarget(nextCfg.category);
    setQuizGuess(null);
    playQuizPattern(nextCfg);
  };

  const submitQuizGuess = (guess: Exclude<SoundCategoryId, 'unknown'>) => {
    if (quizGuess !== null) return;
    setQuizGuess(guess);
    if (guess === quizTarget) {
      setQuizStreak((prev) => {
        const next = prev + 1;
        setQuizBest((b) => Math.max(b, next));
        return next;
      });
    } else {
      setQuizStreak(0);
    }
  };

  const updateItem = (
    category: Exclude<SoundCategoryId, 'unknown'>,
    patch: Partial<AlertConfig>
  ) => {
    setDraft((prev) =>
      prev.map((item) => (item.category === category ? { ...item, ...patch } : item))
    );
    setSavedNotice(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveConfigs(draft);
      setSavedNotice('Alert rules saved to database.');
    } finally {
      setSaving(false);
    }
  };

  const activeSimConfig =
    draft.find((c) => c.category === simCategory) ?? draft[0];

  const runPreview = (cfg: AlertConfig) => {
    setSimCategory(cfg.category);
    setSimActive(true);
    triggerBrowserVibration(
      getHapticVibrationArray(cfg.hapticPattern, settings.hapticIntensity)
    );
    window.setTimeout(() => setSimActive(false), 2600);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Alert Intelligence
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure how SoundHalo translates each detected sound into priority, LED color, haptic cadence, and duplicate suppression rules.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {savedNotice}
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save rules'}
          </button>
        </div>
      </div>

      {/* Haptic Mode Toggle (Distinct Tacton vs Simple Nudge) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Haptic feedback style
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose distinct vibration patterns per sound or a calm single nudge. Critical fire alarms always use urgent repeating pulses.
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-1 shrink-0">
            <button
              type="button"
              aria-pressed={settings.hapticMode === 'tacton'}
              onClick={() => handleHapticModeChange('tacton')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                settings.hapticMode === 'tacton'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Distinct tactons
            </button>
            <button
              type="button"
              aria-pressed={settings.hapticMode === 'simple'}
              onClick={() => handleHapticModeChange('simple')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                settings.hapticMode === 'simple'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Simple nudge
            </button>
          </div>
        </div>
      </section>

      {/* Interactive Visual Alert Simulator */}
      {activeSimConfig && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-6">
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full transition-all duration-300 ${
                    simActive
                      ? activeSimConfig.priority === 'critical'
                        ? 'animate-halo-urgent'
                        : 'animate-halo-slow'
                      : ''
                  }`}
                  style={{
                    border: `4px solid ${activeSimConfig.ledColor}`,
                    backgroundColor: simActive
                      ? `${activeSimConfig.ledColor}30`
                      : `${activeSimConfig.ledColor}12`,
                    boxShadow: simActive
                      ? `0 0 28px ${activeSimConfig.ledColor}70`
                      : 'none',
                  }}
                />
                <span style={{ color: activeSimConfig.ledColor }}>
                  <SoundCategoryIcon category={activeSimConfig.category} className="h-8 w-8" />
                </span>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Visual alert & LED ring simulator
                </p>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {activeSimConfig.label} · {activeSimConfig.ledColorName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeSimConfig.hapticLabel} · Minimum confidence:{' '}
                  <span className="tabular-nums">
                    {Math.round(activeSimConfig.minConfidence * 100)}%
                  </span>
                </p>
                <div className="w-48 pt-1">
                  <HapticPatternBars
                    pattern={activeSimConfig.hapticPattern}
                    color={activeSimConfig.ledColor}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                {draft.map((cfg) => (
                  <button
                    key={cfg.category}
                    type="button"
                    onClick={() => setSimCategory(cfg.category)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      simCategory === cfg.category
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cfg.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => runPreview(activeSimConfig)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Vibrate className="h-4 w-4" aria-hidden="true" />
                Preview pattern
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Sound category cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {draft.map((cfg) => {
          const priorityMeta = getPriorityMeta(cfg.priority);
          return (
            <article
              key={cfg.category}
              className="flex flex-col h-full rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 gap-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: `${cfg.ledColor}20`,
                      color: cfg.ledColor,
                      border: `1px solid ${cfg.ledColor}45`,
                    }}
                  >
                    <SoundCategoryIcon category={cfg.category} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs">
                      <span className={`font-semibold ${priorityMeta.textClass}`}>
                        {priorityMeta.label} priority
                      </span>
                      {cfg.isEmergency && (
                        <>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="text-red-600 dark:text-red-400 font-medium">
                            Bypasses quiet hours
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {cfg.label}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {cfg.description}
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {cfg.enabled ? 'On' : 'Off'}
                  </span>
                  <input
                    type="checkbox"
                    checked={cfg.enabled}
                    onChange={(e) =>
                      updateItem(cfg.category, { enabled: e.target.checked })
                    }
                    className="h-4.5 w-4.5 accent-cyan-500 rounded cursor-pointer"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Suggested response: <span className="text-slate-700 dark:text-slate-300">{cfg.suggestedAction}</span>
                </p>
                <HapticPatternBars pattern={cfg.hapticPattern} color={cfg.ledColor} />
              </div>

              <div className="mt-auto grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800/70">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Vibration pattern
                  </span>
                  <select
                    value={cfg.hapticPattern}
                    onChange={(e) => {
                      const pattern = e.target.value as HapticPatternId;
                      updateItem(cfg.category, {
                        hapticPattern: pattern,
                        hapticLabel: HAPTIC_PATTERNS[pattern].label,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {Object.entries(HAPTIC_PATTERNS).map(([id, info]) => (
                      <option key={id} value={id}>
                        {info.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Priority level
                  </span>
                  <select
                    value={cfg.priority}
                    disabled={cfg.isEmergency}
                    onChange={(e) =>
                      updateItem(cfg.category, {
                        priority: e.target.value as AlertPriority,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-60"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </label>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                    LED color
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {LED_PRESETS.map((preset) => (
                      <button
                        key={preset.hex}
                        type="button"
                        aria-label={`Set ${cfg.label} LED color to ${preset.name}`}
                        onClick={() =>
                          updateItem(cfg.category, {
                            ledColor: preset.hex,
                            ledColorName: preset.name,
                          })
                        }
                        className={`h-6 w-6 rounded-full cursor-pointer transition-transform ${
                          cfg.ledColor.toLowerCase() === preset.hex.toLowerCase()
                            ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#111820] ring-cyan-400 scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      />
                    ))}
                  </div>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Min confidence</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(cfg.minConfidence * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={0.95}
                    step={0.01}
                    value={cfg.minConfidence}
                    onChange={(e) =>
                      updateItem(cfg.category, {
                        minConfidence: Number(e.target.value),
                      })
                    }
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => runPreview(cfg)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Preview LED & haptic
                </button>
                <button
                  type="button"
                  onClick={() => onTestAlert(cfg.category)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Send test alert (Demo)
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {/* Human-in-the-loop Feedback Precision & Threshold Guidance */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-4">
        <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-slate-800/70 pb-3">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            User feedback & threshold guidance
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Summarizes your Correct, False alarm, and Relabel reviews from history ({totalReviewed} reviewed). Reviews help you tune thresholds — they do not retrain the AI model live.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 whitespace-nowrap">Category</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Reviewed</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Correct</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">False alarms</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Relabelled</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Precision</th>
                <th className="py-2.5 pl-3 whitespace-nowrap">Guidance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {feedbackStats.map((row) => (
                <tr key={row.category}>
                  <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {getCategoryLabel(row.category)}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                    {row.totalReviewed}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                    {row.confirmed}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-amber-600 dark:text-amber-400">
                    {row.falseAlarms}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-violet-600 dark:text-violet-400">
                    {row.relabelled}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                    {row.precision !== null ? `${Math.round(row.precision * 100)}%` : '—'}
                  </td>
                  <td className="py-3 pl-3 text-xs text-slate-500 dark:text-slate-400">
                    {row.suggestion ?? (row.totalReviewed === 0 ? 'No reviews yet' : 'Threshold looks steady')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Haptic Pattern Practice Quiz */}
      {(() => {
        const targetCfg = draft.find((c) => c.category === quizTarget) ?? draft[0];
        if (!targetCfg) return null;
        return (
          <section
            data-testid="haptic-practice-section"
            className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800/70 pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Haptic pattern practice
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Play a mystery pulse pattern and match it to the right sound to build muscle memory.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs tabular-nums shrink-0">
                <span className="text-slate-500 dark:text-slate-400">
                  Streak: <strong className="text-slate-900 dark:text-white">{quizStreak}</strong>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Best: <strong className="text-cyan-700 dark:text-cyan-400">{quizBest}</strong>
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Mystery pattern cadence
                </p>
                <div key={quizPulseKey} className="w-60">
                  <HapticPatternBars
                    pattern={targetCfg.hapticPattern}
                    color={quizGuess !== null ? targetCfg.ledColor : '#22D3EE'}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => playQuizPattern(targetCfg)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Vibrate className="h-3.5 w-3.5" aria-hidden="true" />
                    Play mystery pulse
                  </button>
                  <button
                    type="button"
                    onClick={startNextQuizRound}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                  >
                    <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                    Next mystery pattern
                  </button>
                </div>
              </div>

              <div className="space-y-3 lg:max-w-xl w-full">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Which sound uses this pulse?
                </p>
                <div className="flex flex-wrap gap-2">
                  {draft.map((cfg) => {
                    const isPicked = quizGuess === cfg.category;
                    const isRight = cfg.category === quizTarget;
                    let cls =
                      'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800';
                    if (quizGuess !== null) {
                      if (isRight) {
                        cls =
                          'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                      } else if (isPicked) {
                        cls =
                          'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300';
                      } else {
                        cls = 'border-slate-200 dark:border-slate-800 text-slate-400 opacity-60';
                      }
                    }
                    return (
                      <button
                        key={cfg.category}
                        type="button"
                        disabled={quizGuess !== null}
                        onClick={() => submitQuizGuess(cfg.category)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap ${cls}`}
                      >
                        {cfg.label}
                      </button>
                    );
                  })}
                </div>
                {quizGuess !== null && (
                  <p
                    role="status"
                    className={`text-xs font-medium ${
                      quizGuess === quizTarget
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {quizGuess === quizTarget
                      ? `Correct — ${targetCfg.label} uses "${targetCfg.hapticLabel}".`
                      : `Not quite — that pattern belongs to ${targetCfg.label} ("${targetCfg.hapticLabel}").`}
                  </p>
                )}
              </div>
            </div>
          </section>
        );
      })()}
    </div>
  );
}
