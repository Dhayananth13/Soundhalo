import { useEffect, useState } from 'react';
import { Moon, Save, Vibrate } from 'lucide-react';
import { ENVIRONMENT_PROFILES, getHapticVibrationArray } from '../shared/alertEngine';
import type {
  AlertConfig,
  AppSettings,
  EnvironmentProfileId,
  HapticMode,
  MinLoudnessGate,
  SoundCategoryId,
} from '../shared/types';
import { triggerBrowserVibration } from '../lib/audio';

interface PersonalisationViewProps {
  settings: AppSettings;
  configs: AlertConfig[];
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onSaveConfigs: (next: AlertConfig[]) => Promise<void>;
  onApplyProfile: (profileId: EnvironmentProfileId) => Promise<void>;
  onTestAlert: (category: Exclude<SoundCategoryId, 'unknown'>) => Promise<void>;
}

export function PersonalisationView({
  settings,
  configs,
  onSaveSettings,
  onSaveConfigs,
  onApplyProfile,
  onTestAlert,
}: PersonalisationViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await onSaveSettings(draft);
      setNotice('Preferences saved and synced.');
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = async (category: Exclude<SoundCategoryId, 'unknown'>) => {
    const next = configs.map((c) =>
      c.category === category ? { ...c, enabled: !c.enabled } : c
    );
    await onSaveConfigs(next);
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Personalisation
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tailor alert intensity, quiet hours, accessibility visuals, and monitored sounds. Saved automatically to SQLite.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {notice && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {notice}
            </span>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save preferences'}
          </button>
        </div>
      </div>

      {/* Environment profile preset */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-4">
        <div className="border-b border-slate-200 dark:border-slate-800/70 pb-3">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Environment profile preset
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Quickly adapt monitored sounds, loudness filtering, and haptic style for where you are. Fire alarm always stays on.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ENVIRONMENT_PROFILES.map((profile) => {
            const isActive = settings.activeProfile === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onApplyProfile(profile.id)}
                className={`text-left rounded-lg border p-4 cursor-pointer transition-colors ${
                  isActive
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {profile.label}
                  </span>
                  {isActive && (
                    <span className="text-xs font-medium text-cyan-700 dark:text-cyan-400">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {profile.shortNote}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Profile & Haptic Intensity */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-5">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800/70 pb-3">
          Profile & sensory intensity
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Display name
            </span>
            <input
              type="text"
              value={draft.userName}
              onChange={(e) => setDraft({ ...draft, userName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Interface theme
            </span>
            <select
              value={draft.theme}
              onChange={(e) =>
                setDraft({ ...draft, theme: e.target.value as 'dark' | 'light' })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="dark">Dark (default)</option>
              <option value="light">Light</option>
            </select>
          </label>

          <label className="block space-y-2">
            <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>Haptic vibration intensity</span>
              <span className="font-mono tabular-nums">{draft.hapticIntensity}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              step={5}
              value={draft.hapticIntensity}
              onChange={(e) =>
                setDraft({ ...draft, hapticIntensity: Number(e.target.value) })
              }
              className="w-full accent-cyan-500 cursor-pointer"
            />
          </label>

          <label className="block space-y-2">
            <div className="flex justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
              <span>Global minimum confidence</span>
              <span className="font-mono tabular-nums">
                {Math.round(draft.globalMinConfidence * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.35}
              max={0.92}
              step={0.01}
              value={draft.globalMinConfidence}
              onChange={(e) =>
                setDraft({ ...draft, globalMinConfidence: Number(e.target.value) })
              }
              className="w-full accent-cyan-500 cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Haptic feedback mode
            </span>
            <select
              value={draft.hapticMode}
              onChange={(e) =>
                setDraft({ ...draft, hapticMode: e.target.value as HapticMode })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="tacton">Distinct tactons per sound</option>
              <option value="simple">Simple nudge (emergency stays urgent)</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Minimum loudness filter
            </span>
            <select
              value={draft.minLoudnessLevel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  minLoudnessLevel: e.target.value as MinLoudnessGate,
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="any">All volumes (no gate)</option>
              <option value="soft">Soft & louder</option>
              <option value="moderate">Moderate & louder</option>
              <option value="loud">Loud only</option>
            </select>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              Fire alarms always bypass the loudness filter.
            </span>
          </label>
        </div>
      </section>

      {/* Quiet Hours */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white">
              <Moon className="h-4.5 w-4.5 text-violet-400" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold">Quiet hours</h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Silence non-critical alerts while resting. Emergency alerts (such as fire alarms) are never suppressed.
            </p>
          </div>
          <input
            type="checkbox"
            aria-label="Enable quiet hours"
            checked={draft.quietHours.enabled}
            onChange={(e) =>
              setDraft({
                ...draft,
                quietHours: { ...draft.quietHours, enabled: e.target.checked },
              })
            }
            className="h-5 w-5 accent-cyan-500 rounded cursor-pointer mt-1"
          />
        </div>

        <div className="grid grid-cols-2 gap-4 max-w-sm pt-2">
          <label className="block space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">Start time</span>
            <input
              type="time"
              value={draft.quietHours.start}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  quietHours: { ...draft.quietHours, start: e.target.value },
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-slate-500 dark:text-slate-400">End time</span>
            <input
              type="time"
              value={draft.quietHours.end}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  quietHours: { ...draft.quietHours, end: e.target.value },
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
            />
          </label>
        </div>
      </section>

      {/* Accessibility Preferences */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800/70 pb-3">
          Accessibility & notification preferences
        </h3>

        <div className="divide-y divide-slate-200 dark:divide-slate-800/70">
          {[
            {
              key: 'visualFlashing' as const,
              title: 'Visual halo pulsing on alerts',
              desc: 'Animate the alert ring on new notifications for faster peripheral awareness.',
            },
            {
              key: 'reducedMotionAlerts' as const,
              title: 'Reduce alert motion',
              desc: 'Display steady high-contrast borders instead of pulsing animations.',
            },
            {
              key: 'highContrast' as const,
              title: 'High contrast presentation',
              desc: 'Increase border and text legibility emphasis across alerts.',
            },
            {
              key: 'browserNotifications' as const,
              title: 'Browser notification popups',
              desc: 'Attempt native OS notifications when a delivered alert arrives while the tab is open.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-4 py-3.5 cursor-pointer"
            >
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {item.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={draft[item.key]}
                onChange={(e) => {
                  const checked = e.target.checked;
                  if (
                    item.key === 'browserNotifications' &&
                    checked &&
                    typeof Notification !== 'undefined' &&
                    Notification.permission === 'default'
                  ) {
                    Notification.requestPermission().catch(() => undefined);
                  }
                  setDraft({ ...draft, [item.key]: checked });
                }}
                className="h-4.5 w-4.5 accent-cyan-500 rounded cursor-pointer shrink-0"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Monitored categories quick list + Test panel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-5">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Monitored categories & quick alert test
        </h3>
        <div className="flex flex-wrap gap-2.5">
          {configs.map((cfg) => (
            <button
              key={cfg.category}
              type="button"
              onClick={() => toggleCategory(cfg.category)}
              className={`rounded-lg border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                cfg.enabled
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 line-through'
              }`}
            >
              {cfg.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-200 dark:border-slate-800/70">
          <button
            type="button"
            onClick={() =>
              triggerBrowserVibration(
                getHapticVibrationArray('two_short', draft.hapticIntensity)
              )
            }
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Vibrate className="h-4 w-4" aria-hidden="true" />
            Test browser vibration
          </button>
          <button
            type="button"
            onClick={() => onTestAlert('doorbell')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Test doorbell alert (Demo)
          </button>
          <button
            type="button"
            onClick={() => onTestAlert('fire_alarm')}
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-500/20 cursor-pointer"
          >
            Test fire alarm alert (Demo)
          </button>
        </div>
      </section>
    </div>
  );
}
