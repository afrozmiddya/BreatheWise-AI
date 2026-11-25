import type { ReactNode } from 'react';
import type { AqiSeverityTone } from '@/calculations/aqi-scales';

export type BadgeTone = 'emerald' | 'teal' | 'amber' | 'rose' | 'slate';

const BADGE_CLASSES: Record<BadgeTone, string> = {
  emerald:
    'bg-emerald-500/12 text-emerald-700 border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  teal:
    'bg-teal-500/12 text-teal-700 border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  amber:
    'bg-amber-500/12 text-amber-800 border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  rose:
    'bg-rose-500/12 text-rose-700 border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  slate:
    'bg-slate-500/12 text-slate-700 border-slate-500/25 dark:bg-slate-700/40 dark:text-slate-300 dark:border-slate-600/50',
};

const AQI_TONE_CLASSES: Record<AqiSeverityTone, string> = {
  good: BADGE_CLASSES.emerald,
  moderate: BADGE_CLASSES.amber,
  sensitive:
    'bg-orange-500/12 text-orange-800 border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  unhealthy: BADGE_CLASSES.rose,
  very_unhealthy:
    'bg-purple-500/12 text-purple-800 border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
  hazardous:
    'bg-red-600/15 text-red-800 border-red-600/35 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40',
  unavailable: BADGE_CLASSES.slate,
};

export function Badge({
  children,
  tone = 'slate',
  className = '',
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function AqiBadge({
  children,
  severity,
  className = '',
}: {
  children: ReactNode;
  severity: AqiSeverityTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${AQI_TONE_CLASSES[severity]} ${className}`}
    >
      {children}
    </span>
  );
}
