import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Mic, Pause, Square } from 'lucide-react';
import { ENVIRONMENT_PROFILES, getCategoryLabel } from '../shared/alertEngine';
import type {
  AlertConfig,
  AppSettings,
  EnvironmentProfileId,
  NavSection,
  SoundEvent,
  SystemStatusResponse,
  UserFeedbackType,
} from '../shared/types';
import { SoundCategoryIcon, signalVars } from '../lib/soundVisuals';
import { formatRelativeTime, localDayKey } from '../lib/audio';
import { SignalPanel } from './SignalPanel';

interface OverviewViewProps {
  events: SoundEvent[];
  activeEvent: SoundEvent | null;
  configs: AlertConfig[];
  status: SystemStatusResponse | null;
  settings: AppSettings;
  micActive: boolean;
  micPaused: boolean;
  micError: string | null;
  onStartMic: () => void;
  onPauseMic: () => void;
  onStopMic: () => void;
  onAcknowledge: (id: string) => void;
  onFeedback: (id: string, feedback: UserFeedbackType) => void;
  onSaveConfigs: (next: AlertConfig[]) => Promise<void>;
  onApplyProfile: (profileId: EnvironmentProfileId) => void;
  onNavigate: (section: NavSection) => void;
}

const HOUR_MS = 3600 * 1000;

export function OverviewView({
  events,
  activeEvent,
  configs,
  status,
  settings,
  micActive,
  micPaused,
  micError,
  onStartMic,
  onPauseMic,
  onStopMic,
  onAcknowledge,
  onFeedback,
  onSaveConfigs,
  onApplyProfile,
  onNavigate,
}: OverviewViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [savingCategory, setSavingCategory] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);

  // A new live alert always takes over the panel from whatever was being reviewed.
  const activeId = activeEvent?.id ?? null;
  useEffect(() => {
    if (activeId) setSelectedId(null);
  }, [activeId]);

  const shown = events.find((e) => e.id === selectedId) ?? activeEvent ?? events[0] ?? null;

  const todayEvents = useMemo(() => {
    const today = localDayKey(new Date());
    return events.filter((e) => localDayKey(e.timestamp) === today);
  }, [events]);
  const criticalToday = todayEvents.filter((e) => e.priority === 'critical').length;

  const timeline = useMemo(() => {
    const thisHour = Math.floor(Date.now() / HOUR_MS);
    const buckets = Array.from({ length: 8 }, (_, i) => {
      const hour = thisHour - 7 + i;
      return {
        hour,
        label: new Date(hour * HOUR_MS).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        }),
        critical: 0,
        other: 0,
      };
    });
    for (const ev of events) {
      const bucket = buckets[Math.floor(Date.parse(ev.timestamp) / HOUR_MS) - buckets[0].hour];
      if (!bucket) continue;
      if (ev.priority === 'critical') bucket.critical += 1;
      else bucket.other += 1;
    }
    return buckets;
  }, [events]);

  const select = (id: string) => {
    setSelectedId(id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const toggleCategory = async (category: AlertConfig['category']) => {
    setSavingCategory(category);
    setSaveError(false);
    try {
      await onSaveConfigs(
        configs.map((c) => (c.category === category ? { ...c, enabled: !c.enabled } : c))
      );
    } catch {
      setSaveError(true);
    } finally {
      setSavingCategory(null);
    }
  };

  const profileNote = ENVIRONMENT_PROFILES.find((p) => p.id === settings.activeProfile)?.shortNote;
  const listeningLabel = micActive ? 'Listening' : micPaused ? 'Paused' : 'Not listening';

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Overview</h1>

      <SignalPanel
        event={shown}
        settings={settings}
        onAcknowledge={onAcknowledge}
        onFeedback={onFeedback}
      />

      {/* Listening control and environment profile */}
      <section
        aria-label="Listening"
        className="flex flex-col gap-5 rounded-xl border border-line bg-card p-5 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {micActive ? (
            <button
              type="button"
              onClick={onPauseMic}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-5 text-base font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <Pause className="h-4.5 w-4.5" aria-hidden="true" />
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartMic}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-lg bg-brand-500 px-5 text-base font-semibold text-white hover:bg-brand-600"
            >
              <Mic className="h-4.5 w-4.5" aria-hidden="true" />
              {micPaused ? 'Resume listening' : 'Start listening'}
            </button>
          )}
          {(micActive || micPaused) && (
            <button
              type="button"
              onClick={onStopMic}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-4 text-base font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              Stop
            </button>
          )}
          <div className="min-w-0">
            <p className="text-base font-semibold" role="status">{listeningLabel}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {status?.inference.available
                ? `Using ${status.inference.modelName}`
                : 'AI model unavailable, demo alerts only'}
            </p>
          </div>
        </div>

        <div className="lg:max-w-xl">
          <div
            role="group"
            aria-label="Environment profile"
            className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 sm:grid-cols-4 dark:bg-slate-950"
          >
            {ENVIRONMENT_PROFILES.map((profile) => {
              const isActive = settings.activeProfile === profile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onApplyProfile(profile.id)}
                  className={`min-h-10 cursor-pointer whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-card text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {profile.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{profileNote}</p>
        </div>
      </section>

      {micError && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          {micError}
        </div>
      )}

      {/* Sounds being monitored */}
      <section aria-labelledby="sounds-heading">
        <h2 id="sounds-heading" className="mb-3 mt-3 text-xl font-semibold">
          Sounds you follow
        </h2>
        {saveError && (
          <p role="alert" className="mb-3 text-sm text-red-700 dark:text-red-300">
            That change was not saved. Check the connection and try again.
          </p>
        )}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {configs.map((cfg) => {
            const matches = events.filter((e) => e.category === cfg.category);
            const locked = cfg.isEmergency && cfg.enabled;
            return (
              <li
                key={cfg.category}
                className="relative flex items-center gap-3.5 overflow-hidden rounded-xl border border-line bg-card p-4 lg:flex-col lg:items-stretch lg:gap-4"
                style={signalVars(cfg.ledColor)}
              >
                <button
                  type="button"
                  disabled={matches.length === 0}
                  onClick={() => matches[0] && select(matches[0].id)}
                  aria-label={`${cfg.label}, ${matches.length} logged. Show the latest`}
                  className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3.5 text-left disabled:cursor-default lg:flex-col lg:items-start"
                >
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${
                      cfg.enabled
                        ? 'bg-[var(--signal)] text-white'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <SoundCategoryIcon category={cfg.category} className="h-6 w-6" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-base font-semibold group-enabled:group-hover:underline">
                      {cfg.label}
                    </span>
                    <span className="block text-sm text-slate-600 tabular-nums dark:text-slate-300">
                      {matches.length} logged
                    </span>
                  </span>
                </button>

                {locked ? (
                  <span className="shrink-0 text-sm font-medium text-slate-600 lg:flex lg:min-h-[37px] lg:items-center lg:border-t lg:border-line lg:pt-3 dark:text-slate-300">
                    Always on
                  </span>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cfg.enabled}
                    aria-label={`${cfg.label} alerts`}
                    disabled={savingCategory !== null}
                    onClick={() => toggleCategory(cfg.category)}
                    className="flex shrink-0 cursor-pointer items-center justify-between gap-2.5 text-sm font-medium text-slate-600 lg:min-h-[37px] lg:border-t lg:border-line lg:pt-3 dark:text-slate-300"
                  >
                    <span className="w-6 text-left">{cfg.enabled ? 'On' : 'Off'}</span>
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${
                        cfg.enabled ? 'bg-brand-500' : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                    >
                      <span
                        className={`h-5 w-5 rounded-full bg-white transition-transform motion-reduce:transition-none ${
                          cfg.enabled ? 'translate-x-5' : ''
                        }`}
                      />
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grid grid-cols-1 gap-5 pt-2 lg:grid-cols-12">
        {/* Recent sounds */}
        <section
          aria-labelledby="recent-heading"
          className="rounded-xl border border-line bg-card lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
            <h2 id="recent-heading" className="text-xl font-semibold">Recent sounds</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="cursor-pointer text-sm font-medium text-brand-600 hover:underline dark:text-brand-300"
            >
              View full history
            </button>
          </div>
          {events.length === 0 ? (
            <p className="px-5 pb-6 pt-2 text-sm text-slate-600 dark:text-slate-300">
              Sounds appear here as soon as they are detected.
            </p>
          ) : (
            <ul className="pb-2">
              {events.slice(0, 6).map((ev) => {
                const isShown = shown?.id === ev.id;
                return (
                  <li key={ev.id}>
                    <button
                      type="button"
                      aria-pressed={isShown}
                      onClick={() => select(ev.id)}
                      className={`flex min-h-15 w-full cursor-pointer items-center gap-3.5 px-5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                        isShown ? 'bg-slate-100 dark:bg-slate-800' : ''
                      }`}
                    >
                      <span
                        className="signal-chip flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                        style={signalVars(ev.ledColor)}
                      >
                        <SoundCategoryIcon category={ev.category} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-medium">
                          {getCategoryLabel(ev.category)}
                        </span>
                        <span className="block text-sm text-slate-600 tabular-nums dark:text-slate-300">
                          {Math.round(ev.confidence * 100)}% confidence
                          {ev.source === 'demo' ? ', demo' : ''}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-sm tabular-nums">
                        {formatRelativeTime(ev.timestamp)}
                        <span
                          className={`block ${
                            ev.acknowledged
                              ? 'text-slate-500 dark:text-slate-400'
                              : 'font-semibold text-red-700 dark:text-red-300'
                          }`}
                        >
                          {ev.alertStatus !== 'delivered' ? 'No alert sent' : ev.acknowledged ? 'Seen' : 'Not seen'}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Activity and system state */}
        <section
          aria-labelledby="activity-heading"
          className="flex flex-col rounded-xl border border-line bg-card p-5 lg:col-span-5"
        >
          <h2 id="activity-heading" className="text-xl font-semibold">Last 8 hours</h2>
          <p className="mt-1 text-sm text-slate-600 tabular-nums dark:text-slate-300">
            {todayEvents.length} {todayEvents.length === 1 ? 'sound' : 'sounds'} today,{' '}
            {criticalToday} critical
          </p>
          <div className="mt-4 h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timeline} margin={{ top: 4, right: 0, left: -30, bottom: 0 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'currentColor', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--line)' }}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={16}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, (max: number) => Math.max(3, max)]}
                  tick={{ fill: 'currentColor', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'var(--line)', opacity: 0.4 }}
                  contentStyle={{
                    backgroundColor: 'var(--card)',
                    border: '1px solid var(--line)',
                    borderRadius: 8,
                    fontSize: 13,
                  }}
                  itemStyle={{ color: 'inherit' }}
                />
                <Bar dataKey="critical" name="Critical" stackId="a" fill="var(--chart-critical)" maxBarSize={28} isAnimationActive={false} />
                <Bar dataKey="other" name="Other" stackId="a" fill="var(--chart-other)" maxBarSize={28} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-2 flex gap-5 text-sm text-slate-600 dark:text-slate-300">
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-[var(--chart-critical)]" />
              Critical
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-[var(--chart-other)]" />
              Other sounds
            </li>
          </ul>

          <dl className="mt-auto grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-t border-line pt-4 text-sm max-lg:mt-5">
            <dt className="text-slate-600 dark:text-slate-300">Wearable</dt>
            <dd className="text-right font-medium">{status?.device.connected ? 'Connected' : 'Not connected'}</dd>
            <dt className="text-slate-600 dark:text-slate-300">AI model</dt>
            <dd className="text-right font-medium">{status?.inference.available ? 'Ready' : 'Unavailable'}</dd>
            <dt className="text-slate-600 dark:text-slate-300">Audio clips processed</dt>
            <dd className="text-right font-medium tabular-nums">{status?.detection.processedChunks ?? 0}</dd>
          </dl>
        </section>
      </div>
    </div>
  );
}
