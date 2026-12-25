import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Mic, Pause, Square, ArrowRight } from 'lucide-react';
import {
  ENVIRONMENT_PROFILES,
  SOUND_CATEGORIES,
  getCategoryLabel,
  getSourceLabel,
} from '../shared/alertEngine';
import type {
  AppSettings,
  EnvironmentProfileId,
  NavSection,
  SoundEvent,
  SystemStatusResponse,
} from '../shared/types';
import {
  CATEGORY_COLOR_HEX,
  SoundCategoryIcon,
  getPriorityMeta,
} from '../lib/soundVisuals';
import { formatRelativeTime } from '../lib/audio';

interface OverviewViewProps {
  events: SoundEvent[];
  status: SystemStatusResponse | null;
  settings: AppSettings;
  micActive: boolean;
  micPaused: boolean;
  micPermission: 'prompt' | 'granted' | 'denied';
  micError: string | null;
  onStartMic: () => void;
  onPauseMic: () => void;
  onStopMic: () => void;
  onAcknowledge: (id: string) => void;
  onApplyProfile: (profileId: EnvironmentProfileId) => void;
  onNavigate: (section: NavSection) => void;
}

export function OverviewView({
  events,
  status,
  settings,
  micActive,
  micPaused,
  micPermission,
  micError,
  onStartMic,
  onPauseMic,
  onStopMic,
  onAcknowledge,
  onApplyProfile,
  onNavigate,
}: OverviewViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const todayEvents = events.filter((e) => e.timestamp.slice(0, 10) === todayStr);
    const criticalCount = todayEvents.filter((e) => e.priority === 'critical').length;
    const freqMap = new Map<string, number>();
    for (const ev of events) {
      if (ev.category === 'unknown') continue;
      freqMap.set(ev.category, (freqMap.get(ev.category) ?? 0) + 1);
    }
    let topCategory = 'None yet';
    let topCount = 0;
    for (const [cat, count] of freqMap.entries()) {
      if (count > topCount) {
        topCount = count;
        topCategory = getCategoryLabel(cat as SoundEvent['category']);
      }
    }
    return {
      todayCount: todayEvents.length,
      criticalCount,
      topCategory,
      topCount,
    };
  }, [events, todayStr]);

  // Build hourly detections timeline for the last 8 hours
  const timelineData = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ label: string; count: number; critical: number; hourKey: string }> = [];
    for (let i = 7; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 3600 * 1000);
      const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}-${d.getUTCHours()}`;
      const label = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      buckets.push({ label, count: 0, critical: 0, hourKey: key });
    }
    for (const ev of events) {
      const d = new Date(ev.timestamp);
      const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}-${d.getUTCHours()}`;
      const bucket = buckets.find((b) => b.hourKey === key);
      if (bucket) {
        bucket.count += 1;
        if (ev.priority === 'critical') bucket.critical += 1;
      }
    }
    return buckets;
  }, [events]);

  // Category distribution chart data
  const categoryData = useMemo(() => {
    return SOUND_CATEGORIES.map((cat) => ({
      category: cat,
      name: getCategoryLabel(cat),
      count: events.filter((e) => e.category === cat).length,
      color: CATEGORY_COLOR_HEX[cat],
    }));
  }, [events]);

  const recentFeed = events.slice(0, 6);
  const listeningStateLabel = micActive
    ? 'Listening'
    : micPaused
      ? 'Paused'
      : 'Stopped';

  return (
    <div className="space-y-8">
      {/* Hero welcome band */}
      <section className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 dark:border-slate-800/80 pb-7">
        <div className="space-y-2 max-w-2xl">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            Your surroundings, made visible.
          </h2>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400">
            Sound awareness designed around you.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!micActive ? (
            <button
              type="button"
              onClick={onStartMic}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              {micPaused ? 'Resume Listening' : 'Start Listening'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onPauseMic}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500/15 border border-amber-500/40 px-4 py-2.5 text-sm font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pause className="h-4 w-4" aria-hidden="true" />
              Pause
            </button>
          )}
          {(micActive || micPaused) && (
            <button
              type="button"
              onClick={onStopMic}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              Stop
            </button>
          )}
        </div>
      </section>

      {micError && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {micError}
        </div>
      )}

      {/* Environment Profile Switcher (SoundWatch-inspired context awareness) */}
      <section
        aria-label="Environment listening profile"
        className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] px-5 py-4"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Environment profile
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {ENVIRONMENT_PROFILES.find((p) => p.id === settings.activeProfile)?.shortNote}
              {' · '}
              Fire alarm always stays enabled.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {ENVIRONMENT_PROFILES.map((profile) => {
              const isActive = settings.activeProfile === profile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onApplyProfile(profile.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    isActive
                      ? 'border-cyan-500 bg-cyan-500 text-slate-950'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {profile.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4 KPI Stat Cards */}
      <section
        aria-label="Key detection metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sounds detected today
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.todayCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {events.length} total logged in history
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Critical alerts
          </p>
          <p className="mt-2 font-display text-3xl font-bold tabular-nums text-red-600 dark:text-red-400">
            {stats.criticalCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Never suppressed by quiet hours
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Most frequent sound
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white truncate">
            {stats.topCategory}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.topCount > 0 ? `${stats.topCount} logged events` : 'No detections recorded'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Wearable device status
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">
            {status?.device.connected ? 'Connected' : 'Not connected'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {status?.device.mqttBrokerConfigured
              ? 'MQTT broker configured'
              : 'Software-only mode'}
          </p>
        </div>
      </section>

      {/* Prominent live status panel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-800/70 pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Live system status
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Real-time state of audio capture, AI model availability, and alert routing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Live Detection
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-5">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Capture state</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              {micActive && (
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              )}
              {listeningStateLabel}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Microphone permission</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              {micPermission === 'granted'
                ? 'Allowed'
                : micPermission === 'denied'
                  ? 'Blocked'
                  : 'Not requested'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">AI classification model</p>
            <p
              className={`mt-1 text-sm font-semibold ${
                status?.inference.available
                  ? 'text-cyan-700 dark:text-cyan-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {status?.inference.available
                ? status.inference.modelName
                : 'Unavailable (Demo Mode ready)'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Processing pipeline</p>
            <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              {status?.detection.processedChunks ?? 0} audio windows processed
            </p>
          </div>
        </div>
      </section>

      {/* Activity Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6">
          <div className="mb-5">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Detections over time
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hourly environmental sound events across the last 8 hours (includes labeled demo samples).
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="soundhaloCyan" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, (dataMax: number) => Math.max(3, dataMax + 1)]}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid rgba(148,163,184,0.2)',
                    borderRadius: '8px',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Events"
                  stroke="#22D3EE"
                  strokeWidth={2}
                  fill="url(#soundhaloCyan)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-6">
          <div className="mb-5">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Sound categories
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Distribution of logged events across monitored categories.
            </p>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 6, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  domain={[0, (dataMax: number) => Math.max(3, dataMax + 1)]}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={116}
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid rgba(148,163,184,0.2)',
                    borderRadius: '8px',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Count" radius={[0, 6, 6, 0]} barSize={20}>
                  {categoryData.map((entry) => (
                    <Cell key={entry.category} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Live detection feed */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800/80">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent detection feed
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Latest processed events and alert actions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            View full history
          </button>
        </div>

        {recentFeed.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No sound events logged yet. Start listening or trigger a demo event in Live Detection.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('live')}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
            >
              Go to Live Detection
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800/70">
            {recentFeed.map((ev) => {
              const priorityMeta = getPriorityMeta(ev.priority);
              return (
                <div
                  key={ev.id}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-6 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: `${ev.ledColor}1C`,
                        color: ev.ledColor,
                      }}
                    >
                      <SoundCategoryIcon category={ev.category} className="h-5 w-5" />
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {getCategoryLabel(ev.category)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                        <span className={`text-xs font-medium ${priorityMeta.textClass}`}>
                          {priorityMeta.label}
                        </span>
                        {ev.source === 'demo' && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                              Demo
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {formatRelativeTime(ev.timestamp)}
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        {Math.round(ev.confidence * 100)}% confidence
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        {getSourceLabel(ev.source)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 pl-13 sm:pl-0">
                    <span className="text-xs text-slate-500 dark:text-slate-400 hidden md:inline">
                      {ev.hapticLabel}
                    </span>
                    {!ev.acknowledged ? (
                      <button
                        type="button"
                        onClick={() => onAcknowledge(ev.id)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Acknowledge
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">
                        Acknowledged
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
