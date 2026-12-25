import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Search,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import {
  SOUND_CATEGORIES,
  formatDurationLabel,
  formatEventsCsv,
  getAlertStatusLabel,
  getCategoryLabel,
  getLoudnessLabel,
  getSourceLabel,
} from '../shared/alertEngine';
import type { SoundCategoryId, SoundEvent, UserFeedbackType } from '../shared/types';
import { SoundCategoryIcon, getPriorityMeta } from '../lib/soundVisuals';
import { formatTimestamp } from '../lib/audio';

interface HistoryViewProps {
  events: SoundEvent[];
  onAcknowledge: (id: string, nextValue: boolean) => void;
  onFeedback: (id: string, feedback: UserFeedbackType, correctedCategory?: SoundCategoryId) => void;
  onClearHistory: () => Promise<void>;
}

export function HistoryView({
  events,
  onAcknowledge,
  onFeedback,
  onClearHistory,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [relabelRowId, setRelabelRowId] = useState<string | null>(null);
  const [relabelValue, setRelabelValue] = useState<SoundCategoryId>('doorbell');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = events.filter((ev) => {
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && ev.priority !== priorityFilter) return false;
      if (dateFilter && ev.timestamp.slice(0, 10) !== dateFilter) return false;
      if (q) {
        const hay = `${getCategoryLabel(ev.category)} ${ev.rawLabel} ${ev.explanation} ${ev.recommendedAction}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      const diff = Date.parse(a.timestamp) - Date.parse(b.timestamp);
      return sortOrder === 'oldest' ? diff : -diff;
    });
  }, [events, search, categoryFilter, priorityFilter, dateFilter, sortOrder]);

  const handleExportCsv = () => {
    const csv = formatEventsCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `soundhalo-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    try {
      await onClearHistory();
      setConfirmOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Sound event history
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Stored in SQLite without raw audio recordings. Showing{' '}
            <span className="tabular-nums font-medium">{filtered.length}</span> of{' '}
            <span className="tabular-nums font-medium">{events.length}</span> events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={events.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear history
          </button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] p-4">
        <label className="relative lg:col-span-2 block">
          <span className="sr-only">Search by sound name</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sound name or note..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </label>

        <label className="block">
          <span className="sr-only">Filter by category</span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111820] px-3 py-2 text-sm text-slate-900 dark:text-white"
          >
            <option value="all">All categories</option>
            {SOUND_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {getCategoryLabel(cat)}
              </option>
            ))}
            <option value="unknown">Uncertain sound</option>
          </select>
        </label>

        <label className="block">
          <span className="sr-only">Filter by priority</span>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111820] px-3 py-2 text-sm text-slate-900 dark:text-white"
          >
            <option value="all">All priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>

        <div className="flex gap-2">
          <label className="flex-1 min-w-0 block">
            <span className="sr-only">Filter by date</span>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            />
          </label>
          <label className="block shrink-0">
            <span className="sr-only">Sort order</span>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111820] px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
            </select>
          </label>
        </div>
      </div>

      {/* Data table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111820] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No matching sound events found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try adjusting your filters or trigger a sound check from Live Detection.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Sound</th>
                  <th className="py-3 px-3 whitespace-nowrap">Time</th>
                  <th className="py-3 px-3 whitespace-nowrap text-right">Confidence</th>
                  <th className="py-3 px-3 whitespace-nowrap">Priority</th>
                  <th className="py-3 px-3 whitespace-nowrap">Alert status</th>
                  <th className="py-3 px-3 whitespace-nowrap">Source</th>
                  <th className="py-3 px-3 whitespace-nowrap">Feedback</th>
                  <th className="py-3 pl-3 pr-5 whitespace-nowrap text-right">Acknowledged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70 text-sm">
                {filtered.map((ev) => {
                  const priorityMeta = getPriorityMeta(ev.priority);
                  return (
                    <tr
                      key={ev.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-3 min-w-[160px]">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                            style={{ backgroundColor: `${ev.ledColor}1F`, color: ev.ledColor }}
                          >
                            <SoundCategoryIcon category={ev.category} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">
                              {getCategoryLabel(ev.category)}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px] tabular-nums">
                              {ev.rawLabel}
                              {ev.loudnessLevel && (
                                <> · {getLoudnessLabel(ev.loudnessLevel)}</>
                              )}
                              {formatDurationLabel(ev.durationMs) && (
                                <> · {formatDurationLabel(ev.durationMs)}</>
                              )}
                              {typeof ev.latencyMs === 'number' && (
                                <> · {Math.round(ev.latencyMs)} ms</>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatTimestamp(ev.timestamp)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                        {Math.round(ev.confidence * 100)}%
                      </td>
                      <td className={`py-3.5 px-3 font-medium whitespace-nowrap ${priorityMeta.textClass}`}>
                        {priorityMeta.label}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {getAlertStatusLabel(ev.alertStatus)}
                      </td>
                      <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            ev.source === 'demo'
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : 'text-cyan-700 dark:text-cyan-400 font-medium'
                          }
                        >
                          {getSourceLabel(ev.source)}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                        {relabelRowId === ev.id ? (
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label="Select corrected category"
                              value={relabelValue}
                              onChange={(e) => setRelabelValue(e.target.value as SoundCategoryId)}
                              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E1319] px-1.5 py-1 text-xs text-slate-900 dark:text-white"
                            >
                              {SOUND_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {getCategoryLabel(cat)}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                onFeedback(ev.id, 'relabelled', relabelValue);
                                setRelabelRowId(null);
                              }}
                              className="rounded bg-cyan-500 px-2 py-1 text-[11px] font-semibold text-slate-950 cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              aria-label="Cancel relabel"
                              onClick={() => setRelabelRowId(null)}
                              className="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Mark as correct"
                              aria-label={`Mark ${getCategoryLabel(ev.category)} event as correct`}
                              onClick={() => onFeedback(ev.id, 'confirmed')}
                              className={`p-1 rounded cursor-pointer transition-colors ${
                                ev.userFeedback === 'confirmed'
                                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/15'
                                  : 'text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="Mark as false alarm"
                              aria-label={`Mark ${getCategoryLabel(ev.category)} event as false alarm`}
                              onClick={() => onFeedback(ev.id, 'false_alarm')}
                              className={`p-1 rounded cursor-pointer transition-colors ${
                                ev.userFeedback === 'false_alarm'
                                  ? 'text-amber-600 dark:text-amber-400 bg-amber-500/15'
                                  : 'text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRelabelValue(
                                  ev.correctedCategory && ev.correctedCategory !== 'unknown'
                                    ? ev.correctedCategory
                                    : ev.category === 'unknown'
                                      ? 'doorbell'
                                      : ev.category
                                );
                                setRelabelRowId(ev.id);
                              }}
                              className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-400 cursor-pointer"
                            >
                              {ev.userFeedback === 'relabelled' && ev.correctedCategory
                                ? `→ ${getCategoryLabel(ev.correctedCategory)}`
                                : ev.userFeedback === 'false_alarm'
                                  ? 'False'
                                  : ev.userFeedback === 'confirmed'
                                    ? 'Correct'
                                    : 'Relabel'}
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onAcknowledge(ev.id, !ev.acknowledged)}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                            ev.acknowledged
                              ? 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                              : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {ev.acknowledged ? 'Done' : 'Acknowledge'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirmation dialog */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-history-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111820] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h3 id="clear-history-title" className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Clear all sound history?
              </h3>
              <button
                type="button"
                aria-label="Close confirmation dialog"
                onClick={() => setConfirmOpen(false)}
                className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              This permanently removes all {events.length} logged events from the local SQLite database. Export a CSV copy first if you want to keep a record.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={handleConfirmClear}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
              >
                {clearing ? 'Clearing...' : 'Delete all events'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
