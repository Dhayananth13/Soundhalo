import type { ReactNode } from 'react';

interface HaloDialProps {
  /** Ring colour, normally the sound's LED colour. */
  color: string;
  /** 0 to 1. Drawn as the lit part of the ring. */
  value: number;
  /** Adds the pulsing outer halo used while an alert needs attention. */
  pulse?: 'none' | 'steady' | 'slow' | 'urgent';
  className?: string;
  children: ReactNode;
}

const SIZE = 320;
const C = SIZE / 2;
const R = 112;
const CIRCUMFERENCE = 2 * Math.PI * R;
const TICKS = Array.from({ length: 60 }, (_, i) => i);

/** SoundHalo's signature ring: the lit arc shows how sure the classifier is. */
export function HaloDial({
  color,
  value,
  pulse = 'none',
  className = '',
  children,
}: HaloDialProps) {
  const lit = Math.max(0, Math.min(1, value));
  const angle = lit * 2 * Math.PI;

  return (
    <div className={`relative aspect-square shrink-0 ${className}`}>
      <div
        aria-hidden="true"
        className="absolute inset-[20%] rounded-full blur-2xl"
        style={{ backgroundColor: color, opacity: color === '#FFFFFF' ? 0.1 : pulse === 'none' ? 0.22 : 0.5 }}
      />
      {pulse !== 'none' && (
        <div
          aria-hidden="true"
          className={`absolute inset-[6%] rounded-full border-2 ${
            pulse === 'urgent' ? 'animate-halo-urgent' : pulse === 'slow' ? 'animate-halo-slow' : ''
          }`}
          style={{ borderColor: color, boxShadow: `0 0 40px ${color}, inset 0 0 40px ${color}` }}
        />
      )}
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" className="absolute inset-0 h-full w-full">
        {TICKS.map((i) => {
          const a = (i / TICKS.length) * 2 * Math.PI;
          const inner = i % 5 === 0 ? 134 : 137;
          const outer = i % 5 === 0 ? 146 : 141;
          return (
            <line
              key={i}
              x1={C + inner * Math.sin(a)}
              y1={C - inner * Math.cos(a)}
              x2={C + outer * Math.sin(a)}
              y2={C - outer * Math.cos(a)}
              stroke={a <= angle ? color : 'currentColor'}
              strokeOpacity={a <= angle ? 1 : 0.28}
              strokeWidth={i % 5 === 0 ? 3 : 2}
              strokeLinecap="round"
            />
          );
        })}
        <circle cx={C} cy={C} r={R} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="13" />
        {lit > 0 && (
          <>
            <circle
              cx={C}
              cy={C}
              r={R}
              fill="none"
              stroke={color}
              strokeWidth="13"
              strokeLinecap="round"
              strokeDasharray={`${lit * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              transform={`rotate(-90 ${C} ${C})`}
              className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none"
            />
            <circle cx={C + R * Math.sin(angle)} cy={C - R * Math.cos(angle)} r="10" fill="#FFFFFF" />
          </>
        )}
      </svg>
      <div className="absolute inset-[23%] flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}
