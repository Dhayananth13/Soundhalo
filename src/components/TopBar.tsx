import { Menu, Moon, Sun } from 'lucide-react';
import type { NavSection, SystemStatusResponse } from '../shared/types';

interface TopBarProps {
  activeSection: NavSection;
  status: SystemStatusResponse | null;
  wsConnected: boolean;
  micActive: boolean;
  micPermission: 'prompt' | 'granted' | 'denied';
  theme: 'dark' | 'light';
  userName: string;
  onOpenMobileNav: () => void;
  onToggleTheme: () => void;
  onNavigate: (section: NavSection) => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  live: 'Live Detection',
  glance: 'Glance Mode',
  history: 'Sound History',
  alerts: 'Alert Intelligence',
  personalisation: 'Personalisation',
  devices: 'Device Management',
  settings: 'Settings',
};

const USER_AVATAR = '/src/assets/images/soundhalo_user_avatar_1798127744994.jpg';

export function TopBar({
  activeSection,
  status,
  wsConnected,
  micActive,
  micPermission,
  theme,
  userName,
  onOpenMobileNav,
  onToggleTheme,
  onNavigate,
}: TopBarProps) {
  const modelReady = status?.inference.available ?? false;
  const deviceConnected = status?.device.connected ?? false;

  const micLabel = micActive
    ? 'Mic on'
    : micPermission === 'denied'
      ? 'Mic blocked'
      : 'Mic idle';

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B0F14]/90 backdrop-blur-md px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
          {SECTION_TITLES[activeSection]}
        </h1>
      </div>

      {/* Real live status strip rendered as clean unboxed typography */}
      <div className="hidden xl:flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
        <span className="inline-flex items-center gap-1.5">
          {wsConnected && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
          )}
          <span className={wsConnected ? 'text-slate-800 dark:text-slate-200' : ''}>
            {wsConnected ? 'System live' : 'Connecting'}
          </span>
        </span>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className={`hover:underline cursor-pointer ${
            modelReady
              ? 'text-cyan-700 dark:text-cyan-400'
              : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          AI: {modelReady ? status?.inference.statusLabel : 'Unavailable'}
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
        <button
          type="button"
          onClick={() => onNavigate('live')}
          className={`inline-flex items-center gap-1.5 hover:underline cursor-pointer ${
            micActive ? 'text-emerald-700 dark:text-emerald-400' : ''
          }`}
        >
          {micActive && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"
              aria-hidden="true"
            />
          )}
          {micLabel}
        </button>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
        <button
          type="button"
          onClick={() => onNavigate('devices')}
          className="hover:underline cursor-pointer"
        >
          Pi: {deviceConnected ? 'Connected' : 'Not connected'}
        </button>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          {theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('personalisation')}
          aria-label={`Profile settings for ${userName}`}
          className="flex items-center gap-2.5 rounded-lg pr-1 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
        >
          <img
            src={USER_AVATAR}
            alt={userName}
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <span className="hidden sm:inline text-sm font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
            {userName}
          </span>
        </button>
      </div>
    </header>
  );
}
