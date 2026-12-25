import { useEffect, useMemo, useState } from 'react';
import { Mic, MicOff, Pause, Square } from 'lucide-react';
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
const TIMELINE_HOURS = 8;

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

  const now = Date.now();
  const timelineEvents = events.filter((e) => {
    const age = now - Date.parse(e.timestamp);
    return age >= 0 && age <= TIMELINE_HOURS * HOUR_MS;
  });
  const timelineLabels = [8, 6, 4, 2].map((h) => ({
    left: `${((TIMELINE_HOURS - h) / TIMELINE_HOURS) * 100}%`,
    text: new Date(now - h * HOUR_MS).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
  }));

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

  const firstName = settings.userName.trim().split(/\s+/)[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-semibold">
            {firstName ? `${firstName}’s surroundings` : 'Your surroundings'}
          </h1>
          <p className="mt-1 text-slate-600 max-sm:sr-only dark:text-slate-300">{profileNote}</p>
        </div>
        <div
          role="group"
          aria-label="Environment profile"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none]"
        >
          {ENVIRONMENT_PROFILES.map((profile) => {
            const isActive = settings.activeProfile === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onApplyProfile(profile.id)}
                className={`min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors sm:px-5 ${
                  isActive
                    ? 'border-slate-700 bg-slate-800 text-white dark:border-slate-400/50 dark:bg-slate-700'
                    : 'border-line bg-card hover:border-slate-400'
                }`}
              >
                {profile.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <SignalPanel
            event={shown}
            settings={settings}
            onAcknowledge={onAcknowledge}
            onFeedback={onFeedback}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 lg:col-span-4 lg:grid-rows-[1fr_auto_auto]">
          <section
            aria-label="Listening"
            className="col-span-2 flex items-center gap-5 rounded-xl border border-line bg-card p-5 lg:flex-col lg:justify-center lg:text-center"
          >
            <button
              type="button"
              onClick={micActive ? onPauseMic : onStartMic}
              aria-label={micActive ? 'Pause listening' : micPaused ? 'Resume listening' : 'Start listening'}
              className={`relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center rounded-full text-white transition-colors lg:h-24 lg:w-24 ${
                micActive ? 'bg-slate-600 hover:bg-slate-500' : 'bg-brand-500 hover:bg-brand-600'
              }`}
            >
              {micActive && (
                <span
                  aria-hidden="true"
                  className={`absolute -inset-2 rounded-full border-2 border-brand-400 ${
                    settings.reducedMotionAlerts ? '' : 'animate-halo-slow'
                  }`}
                />
              )}
              {micActive ? <Pause className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
            </button>
            <div className="min-w-0">
              <p role="status" className="text-xl font-semibold">{listeningLabel}</p>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                {status?.inference.available
                  ? `Using ${status.inference.modelName}`
                  : 'AI model unavailable, demo alerts only'}
              </p>
              {(micActive || micPaused) && (
                <button
                  type="button"
                  onClick={onStopMic}
                  className="mt-3 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-slate-300 px-4 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  Stop
                </button>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-line bg-card px-5 py-4">
            <p className="text-4xl font-semibold tabular-nums">{todayEvents.length}</p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {todayEvents.length === 1 ? 'Sound' : 'Sounds'} today
            </p>
          </section>
          <section className="rounded-xl border border-line bg-card px-5 py-4">
            <p className={`text-4xl font-semibold tabular-nums ${criticalToday > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>
              {criticalToday}
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Critical today</p>
          </section>
          <button
            type="button"
            onClick={() => onNavigate('devices')}
            className="col-span-2 flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-full border border-line bg-card px-6 text-sm hover:border-slate-400"
          >
            <span className="font-medium">Wearable</span>
            <span className="text-slate-600 dark:text-slate-300">
              {status?.device.connected ? 'Connected' : 'Not connected'}
            </span>
          </button>
        </div>
      </div>

      {micError && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          <MicOff className="h-5 w-5 shrink-0" aria-hidden="true" />
          {micError}
        </div>
      )}

      {/* Sounds being monitored */}
      <section aria-labelledby="sounds-heading">
        <h2 id="sounds-heading" className="mb-3 mt-3 text-xl font-semibold">Sounds you follow</h2>
        {saveError && (
          <p role="alert" className="mb-3 text-sm text-red-700 dark:text-red-300">
            That change was not saved. Check the connection and try again.
          </p>
        )}
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {configs.map((cfg, idx) => {
            const matches = events.filter((e) => e.category === cfg.category);
            const locked = cfg.isEmergency && cfg.enabled;
            return (
              <li
                key={cfg.category}
                className={`glass relative flex min-h-40 flex-col justify-between gap-4 rounded-xl border border-line bg-card p-4 ${
                  idx === configs.length - 1 ? 'max-md:col-span-2 max-md:min-h-0' : ''
                }`}
                style={signalVars(cfg.ledColor)}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-full ${
                      cfg.enabled
                        ? 'signal-chip'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <SoundCategoryIcon category={cfg.category} className="h-6 w-6" />
                  </span>
                  {locked ? (
                    <span className="py-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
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
                      className="-m-2 flex min-h-11 cursor-pointer items-center p-2"
                    >
                      <span aria-hidden="true" className="switch" data-on={cfg.enabled} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  disabled={matches.length === 0}
                  onClick={() => matches[0] && select(matches[0].id)}
                  aria-label={`${cfg.label}, ${matches.length} logged. Show the latest`}
                  className="cursor-pointer text-left enabled:hover:underline disabled:cursor-default"
                >
                  <span className="block text-base font-semibold">{cfg.label}</span>
                  <span className="block text-sm text-slate-600 tabular-nums dark:text-slate-300">
                    {cfg.enabled ? `${matches.length} logged` : 'Off'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Activity */}
      <section aria-labelledby="recent-heading" className="pt-2">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="recent-heading" className="text-xl font-semibold">Activity</h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="cursor-pointer text-sm font-medium text-brand-700 hover:underline dark:text-brand-300"
          >
            View full history
          </button>
        </div>

        {/* Last 8 hours as one strip. The cards below hold the same events for keyboard users. */}
        <div className="glass rounded-xl border border-line bg-card px-6 pb-4 pt-5" aria-hidden="true">
          <div className="relative h-16">
            <div className="absolute inset-x-0 top-1/2 h-px bg-slate-400/60" />
            {Array.from({ length: 33 }, (_, i) => (
              <span
                key={i}
                className="absolute top-1/2 w-px -translate-y-1/2 bg-slate-400/60"
                style={{ left: `${(i / 32) * 100}%`, height: i % 4 === 0 ? 16 : 7 }}
              />
            ))}
            {timelineEvents.map((ev) => {
              const isShown = shown?.id === ev.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  tabIndex={-1}
                  title={`${getCategoryLabel(ev.category)}, ${formatRelativeTime(ev.timestamp)}`}
                  onClick={() => setSelectedId(ev.id)}
                  className="dense absolute top-0 flex h-16 w-6 -translate-x-1/2 cursor-pointer items-center justify-center"
                  style={{
                    left: `${100 - ((now - Date.parse(ev.timestamp)) / (TIMELINE_HOURS * HOUR_MS)) * 100}%`,
                  }}
                >
                  <span
                    className={`rounded-full transition-[height,width] ${
                      isShown ? 'w-2 ring-2 ring-slate-900 dark:ring-white' : 'w-1.5'
                    }`}
                    style={{
                      backgroundColor: ev.ledColor,
                      height: ev.priority === 'critical' ? 56 : ev.priority === 'high' ? 40 : 28,
                    }}
                  />
                </button>
              );
            })}
          </div>
          <div className="relative mt-2 h-5 text-xs text-slate-600 tabular-nums dark:text-slate-300">
            {timelineLabels.map((l, i) => (
              <span
                key={l.left}
                className={`absolute whitespace-nowrap ${i === 0 ? '' : '-translate-x-1/2'} ${i % 2 ? 'max-sm:hidden' : ''}`}
                style={{ left: l.left }}
              >
                {l.text}
              </span>
            ))}
            <span className="absolute right-0 font-semibold">Now</span>
          </div>
        </div>

        {events.length === 0 ? (
          <p className="mt-4 text-slate-600 dark:text-slate-300">
            Sounds appear here as soon as they are detected.
          </p>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {events.slice(0, 6).map((ev) => {
              const isShown = shown?.id === ev.id;
              return (
                <li key={ev.id}>
                  <button
                    type="button"
                    aria-pressed={isShown}
                    onClick={() => select(ev.id)}
                    className={`glass flex w-full cursor-pointer items-center gap-4 rounded-xl border bg-card p-3.5 text-left ${
                      isShown ? 'border-slate-500 dark:border-slate-300' : 'border-line hover:border-slate-400'
                    }`}
                  >
                    <span
                      className="signal-chip flex h-14 w-14 shrink-0 items-center justify-center rounded-lg"
                      style={signalVars(ev.ledColor)}
                    >
                      <SoundCategoryIcon category={ev.category} className="h-7 w-7" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold">
                        {getCategoryLabel(ev.category)}
                      </span>
                      <span className="block text-sm text-slate-600 tabular-nums dark:text-slate-300">
                        {formatRelativeTime(ev.timestamp)}, {Math.round(ev.confidence * 100)}%
                        {ev.source === 'demo' ? ', demo' : ''}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-sm ${
                        ev.acknowledged
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'font-semibold text-red-700 dark:text-red-300'
                      }`}
                    >
                      {ev.alertStatus !== 'delivered' ? 'No alert' : ev.acknowledged ? 'Seen' : 'Not seen'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
