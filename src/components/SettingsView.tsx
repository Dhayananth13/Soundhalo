import { useEffect, useState } from 'react';
import { ShieldCheck, Save, AlertTriangle } from 'lucide-react';
import type { AppSettings, SystemStatusResponse } from '../shared/types';

interface SettingsViewProps {
  settings: AppSettings;
  status: SystemStatusResponse | null;
  onSaveSettings: (next: AppSettings) => Promise<void>;
}

export function SettingsView({
  settings,
  status,
  onSaveSettings,
}: SettingsViewProps) {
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
      setNotice('Settings saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Settings
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            AI inference backend selection, privacy safeguards, and safety documentation.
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
            {saving ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </div>

      {/* AI Classification Engine */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-5">
        <div className="border-b border-slate-200 dark:border-slate-800/70 pb-3">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            AI sound classification engine
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            SoundHalo never substitutes simulated results when an AI model is unavailable.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">Local Python YAMNet service</p>
            <p className="font-semibold text-slate-900 dark:text-white">
              {status?.inference.pythonService.reachable
                ? status.inference.pythonService.modelStatus
                : status?.inference.pythonService.configured
                  ? `Configured (${status.inference.pythonService.modelStatus})`
                  : 'Not configured'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Run <code className="font-mono">python_service/main.py</code> locally and set{' '}
              <code className="font-mono">PYTHON_INFERENCE_URL</code> on the server.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">Server-side Gemini audio model</p>
            <p className="font-semibold text-slate-900 dark:text-white">
              {status?.inference.geminiService.configured
                ? `Configured (${status.inference.geminiService.modelName})`
                : 'Not configured'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Runs strictly server-side with zero audio retention when local-only mode is disabled.
            </p>
          </div>
        </div>

        <div className="space-y-4 pt-2">
          <label className="block space-y-1.5 max-w-md">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Preferred classification backend
            </span>
            <select
              value={draft.preferredInferenceBackend}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  preferredInferenceBackend: e.target
                    .value as AppSettings['preferredInferenceBackend'],
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-3.5 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="auto">Auto (prefer local YAMNet, then server Gemini)</option>
              <option value="python_yamnet">Local Python YAMNet only</option>
              <option value="gemini_audio">Server-side Gemini audio only</option>
            </select>
          </label>
        </div>
      </section>

      {/* Privacy & Data Handling */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800/70 pb-3">
          <ShieldCheck className="h-4.5 w-4.5 text-emerald-500" aria-hidden="true" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Privacy & audio protection
          </h3>
        </div>

        <label className="flex items-start justify-between gap-4 py-2 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Local-only processing mode
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              When enabled, audio clips are never sent to cloud inference APIs—only a local Python YAMNet service will be used. Disable to allow server-side Gemini audio classification.
            </p>
          </div>
          <input
            type="checkbox"
            checked={draft.localProcessingOnly}
            onChange={(e) =>
              setDraft({ ...draft, localProcessingOnly: e.target.checked })
            }
            className="h-4.5 w-4.5 accent-cyan-500 rounded cursor-pointer mt-1 shrink-0"
          />
        </label>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 space-y-1">
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            Raw audio recording storage: Disabled (enforced)
          </p>
          <p>
            Microphone access is only opened after you explicitly click Start Listening, and released immediately when paused or stopped. Only structured detection metadata (category, confidence, timestamp) is stored in SQLite.
          </p>
        </div>
      </section>

      {/* Safety Notice */}
      <section className="rounded-xl border border-amber-500/30 bg-amber-500/8 p-6 flex items-start gap-3.5">
        <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 text-sm text-amber-900 dark:text-amber-200">
          <h3 className="font-semibold">Important safety disclaimer</h3>
          <p className="text-xs leading-relaxed opacity-90">
            SoundHalo is an assistive environmental awareness prototype designed to complement your awareness. It is not a certified fire alarm, life-safety, or emergency-warning device. AI sound classifiers carry uncertainty and may miss sounds or produce false positives in noisy spaces. Always maintain certified visual/strobe smoke and carbon monoxide detectors.
          </p>
        </div>
      </section>
    </div>
  );
}
