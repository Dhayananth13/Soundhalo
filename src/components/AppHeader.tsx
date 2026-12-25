import { useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import {
  Activity,
  BellRing,
  Cpu,
  Ellipsis,
  History,
  LayoutDashboard,
  Moon,
  Settings,
  SlidersHorizontal,
  Sun,
  Watch,
  X,
} from 'lucide-react';
import type { NavSection, SystemStatusResponse } from '../shared/types';
import { SoundHaloLogo } from '../lib/soundVisuals';

interface NavItem {
  id: NavSection;
  label: string;
  short: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', short: 'Overview', icon: LayoutDashboard },
  { id: 'live', label: 'Live Detection', short: 'Live', icon: Activity },
  { id: 'glance', label: 'Glance Mode', short: 'Glance', icon: Watch },
  { id: 'history', label: 'Sound History', short: 'History', icon: History },
  { id: 'alerts', label: 'Alert Intelligence', short: 'Alert rules', icon: BellRing },
  { id: 'personalisation', label: 'Personalisation', short: 'Personalise', icon: SlidersHorizontal },
  { id: 'devices', label: 'Device Management', short: 'Devices', icon: Cpu },
  { id: 'settings', label: 'Settings', short: 'Settings', icon: Settings },
];

const MOBILE_PRIMARY = NAV_ITEMS.slice(0, 4);
const MOBILE_MORE = NAV_ITEMS.slice(4);
const USER_AVATAR = '/src/assets/images/soundhalo_user_avatar_1798127744994.jpg';

interface AppHeaderProps {
  active: NavSection;
  status: SystemStatusResponse | null;
  wsConnected: boolean;
  micActive: boolean;
  theme: 'dark' | 'light';
  userName: string;
  unacknowledgedCount: number;
  onToggleTheme: () => void;
  onNavigate: (section: NavSection) => void;
}

function CountBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="min-w-5 rounded-full bg-[#BE2F27] px-1.5 text-center text-xs font-semibold leading-5 text-white tabular-nums">
      {count}
      <span className="sr-only"> unacknowledged</span>
    </span>
  );
}

export function AppHeader({
  active,
  status,
  wsConnected,
  micActive,
  theme,
  userName,
  unacknowledgedCount,
  onToggleTheme,
  onNavigate,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-page/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1360px] items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="flex shrink-0 cursor-pointer items-center gap-2.5"
        >
          <SoundHaloLogo className="hidden h-7 w-7 min-[360px]:block" />
          <span className="font-display text-lg font-bold">SoundHalo</span>
        </button>

        <nav
          aria-label="Main navigation"
          className="hidden min-w-0 flex-1 items-center justify-center lg:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-2 text-sm font-medium transition-colors xl:px-4 ${
                  isActive
                    ? 'border-line bg-slate-800 text-white dark:border-slate-400/40 dark:bg-slate-800'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.short}
                {item.id === 'history' && <CountBadge count={unacknowledgedCount} />}
              </button>
            );
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1.5 lg:ml-0">
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 rounded-full ${
                !wsConnected
                  ? 'bg-amber-500'
                  : micActive
                    ? 'bg-emerald-600 dark:bg-emerald-400'
                    : 'border-2 border-slate-500 dark:border-slate-400'
              }`}
            />
            {!wsConnected ? 'Connecting' : micActive ? 'Listening' : 'Mic off'}
            <span className="sr-only">
              . AI model {status?.inference.available ? 'ready' : 'unavailable'}
            </span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-line bg-card text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('personalisation')}
            aria-label={`Profile settings for ${userName}`}
            title={userName}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full"
          >
            <img
              src={USER_AVATAR}
              alt=""
              className="h-8 w-8 rounded-full border border-line object-cover"
            />
          </button>
        </div>
      </div>
    </header>
  );
}

/** Thumb-reach navigation for phones and tablets. */
export function MobileTabBar({
  active,
  unacknowledgedCount,
  onNavigate,
}: Pick<AppHeaderProps, 'active' | 'unacknowledgedCount' | 'onNavigate'>) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const firstItemRef = useRef<HTMLButtonElement | null>(null);
  const moreActive = MOBILE_MORE.some((i) => i.id === active);

  useEffect(() => {
    if (!moreOpen) return;
    firstItemRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const go = (id: NavSection) => {
    setMoreOpen(false);
    onNavigate(id);
  };

  const tabClass = (isActive: boolean) =>
    `relative flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full text-xs font-medium ${
      isActive
        ? 'bg-slate-800 text-white dark:bg-slate-700'
        : 'text-slate-600 dark:text-slate-300'
    }`;

  return (
    <div className="lg:hidden">
      {moreOpen && (
        <>
          <div
            className="fixed inset-0 z-30 bg-slate-950/50"
            aria-hidden="true"
            onClick={() => setMoreOpen(false)}
          />
          <div
            id="more-menu"
            className="glass fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-3xl border border-line bg-card p-2.5"
          >
            {MOBILE_MORE.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  ref={idx === 0 ? firstItemRef : undefined}
                  type="button"
                  aria-current={active === item.id ? 'page' : undefined}
                  onClick={() => go(item.id)}
                  className={`flex min-h-13 w-full cursor-pointer items-center gap-3.5 rounded-lg px-3 text-base font-medium ${
                    active === item.id
                      ? 'bg-brand-500/10 text-brand-700 dark:text-brand-300'
                      : ''
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </>
      )}

      <nav
        aria-label="Main navigation"
        className="glass fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex h-18 max-w-md gap-1 rounded-full border border-line bg-card p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)]"
      >
        {MOBILE_PRIMARY.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active === item.id ? 'page' : undefined}
              onClick={() => go(item.id)}
              className={tabClass(!moreOpen && active === item.id)}
            >
              <Icon className="h-5.5 w-5.5" />
              {item.short}
              {item.id === 'history' && unacknowledgedCount > 0 && (
                <span className="absolute left-1/2 top-1 ml-1.5">
                  <CountBadge count={unacknowledgedCount} />
                </span>
              )}
            </button>
          );
        })}
        <button
          ref={moreButtonRef}
          type="button"
          aria-expanded={moreOpen}
          aria-controls="more-menu"
          onClick={() => setMoreOpen((v) => !v)}
          className={tabClass(moreOpen || moreActive)}
        >
          {moreOpen ? <X className="h-5.5 w-5.5" /> : <Ellipsis className="h-5.5 w-5.5" />}
          More
        </button>
      </nav>
    </div>
  );
}
