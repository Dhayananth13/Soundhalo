import React from 'react';
import {
  Baby,
  Bell,
  CarFront,
  Flame,
  HelpCircle,
  ShieldAlert,
} from 'lucide-react';
import { HAPTIC_PATTERNS } from '../shared/alertEngine';
import type { AlertPriority, HapticPatternId, SoundCategoryId } from '../shared/types';

export const CATEGORY_COLOR_HEX: Record<SoundCategoryId, string> = {
  doorbell: '#3B82F6',
  vehicle_horn: '#F97316',
  fire_alarm: '#EF4444',
  baby_crying: '#F59E0B',
  glass_breaking: '#8B5CF6',
  unknown: '#64748B',
};

export function SoundCategoryIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: SoundCategoryId;
  className?: string;
}) {
  switch (category) {
    case 'doorbell':
      return <Bell className={className} aria-hidden="true" />;
    case 'vehicle_horn':
      return <CarFront className={className} aria-hidden="true" />;
    case 'fire_alarm':
      return <Flame className={className} aria-hidden="true" />;
    case 'baby_crying':
      return <Baby className={className} aria-hidden="true" />;
    case 'glass_breaking':
      return <ShieldAlert className={className} aria-hidden="true" />;
    default:
      return <HelpCircle className={className} aria-hidden="true" />;
  }
}

export function getPriorityMeta(priority: AlertPriority): {
  label: string;
  textClass: string;
  surfaceClass: string;
  dotColor: string;
} {
  switch (priority) {
    case 'critical':
      return {
        label: 'Critical',
        textClass: 'text-red-600 dark:text-red-400',
        surfaceClass: 'bg-red-500/12 border-red-500/30',
        dotColor: '#EF4444',
      };
    case 'high':
      return {
        label: 'High',
        textClass: 'text-orange-600 dark:text-orange-400',
        surfaceClass: 'bg-orange-500/12 border-orange-500/30',
        dotColor: '#F97316',
      };
    case 'medium':
      return {
        label: 'Medium',
        textClass: 'text-blue-600 dark:text-blue-400',
        surfaceClass: 'bg-blue-500/12 border-blue-500/30',
        dotColor: '#3B82F6',
      };
    default:
      return {
        label: 'Low',
        textClass: 'text-slate-600 dark:text-slate-400',
        surfaceClass: 'bg-slate-500/10 border-slate-500/20',
        dotColor: '#64748B',
      };
  }
}

export function SoundHaloLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="18"
        cy="18"
        r="15"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeOpacity="0.28"
        className="text-cyan-400"
      />
      <circle
        cx="18"
        cy="18"
        r="10.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeOpacity="0.72"
        className="text-cyan-400"
      />
      <circle
        cx="18"
        cy="18"
        r="4.5"
        fill="currentColor"
        className="text-cyan-400"
      />
      <path
        d="M27.5 10.5C29.4 12.5 30.5 15.1 30.5 18C30.5 20.9 29.4 23.5 27.5 25.5"
        stroke="#8B5CF6"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Visualizes a haptic motor cadence as proportional pulse bars over time.
 */
export function HapticPatternBars({
  pattern,
  color = '#22D3EE',
  compact = false,
}: {
  pattern: HapticPatternId;
  color?: string;
  compact?: boolean;
}) {
  const segments = HAPTIC_PATTERNS[pattern]?.segments ?? [180, 120, 180];
  const total = segments.reduce((sum, n) => sum + n, 0) || 1;

  return (
    <div
      className={`flex items-center gap-1 ${compact ? 'h-4' : 'h-7'}`}
      aria-label={`Vibration cadence: ${HAPTIC_PATTERNS[pattern]?.label ?? pattern}`}
      role="img"
    >
      {segments.map((ms, idx) => {
        const isPulse = idx % 2 === 0;
        const widthPct = Math.max(8, Math.round((ms / total) * 100));
        return (
          <span
            key={`${pattern}-${idx}`}
            className="block rounded-sm transition-opacity duration-200"
            style={{
              width: `${widthPct}%`,
              height: isPulse ? (compact ? '12px' : '22px') : compact ? '4px' : '6px',
              backgroundColor: isPulse ? color : 'rgba(148, 163, 184, 0.25)',
              opacity: isPulse ? 0.92 : 0.45,
            }}
          />
        );
      })}
    </div>
  );
}
