export type FreshnessValue = 'fresh' | 'aging' | 'stale' | 'unavailable';

export const WHO_GUIDELINES: Record<string, { guideline: string; label: string }> = {
  pm2_5: { guideline: '15 µg/m³ (24h avg)', label: 'WHO Benchmark' },
  pm10: { guideline: '45 µg/m³ (24h avg)', label: 'WHO Benchmark' },
  nitrogen_dioxide: { guideline: '25 µg/m³ (24h avg)', label: 'WHO Benchmark' },
  ozone: { guideline: '100 µg/m³ (8h avg)', label: 'WHO Benchmark' },
  sulphur_dioxide: { guideline: '40 µg/m³ (24h avg)', label: 'WHO Benchmark' },
  carbon_monoxide: { guideline: '4 mg/m³ (24h avg)', label: 'WHO Benchmark' },
};

const CPCB_ERROR_RULES: Array<{ match: (msg: string) => boolean; message: string }> = [
  {
    match: (m) =>
      m.includes('401') ||
      m.toLowerCase().includes('api key') ||
      m.toLowerCase().includes('unauthorized'),
    message:
      'Authentication failed — the CPCB API key is invalid or missing. Contact the administrator.',
  },
  {
    match: (m) => m.includes('403'),
    message: 'Access denied — the CPCB service rejected the request (HTTP 403).',
  },
  {
    match: (m) => m.includes('400'),
    message: 'Invalid request — check city name or coordinates (HTTP 400).',
  },
  {
    match: (m) => m.includes('429'),
    message: 'Rate limit exceeded — too many requests. Please try again in a minute.',
  },
  {
    match: (m) => m.includes('500') || m.includes('502') || m.includes('503'),
    message: 'Server error — the CPCB upstream service is temporarily unavailable.',
  },
  {
    match: (m) => m.includes('timeout') || m.includes('TIMEOUT'),
    message: 'Request timed out — check your network connectivity and retry.',
  },
  {
    match: (m) =>
      m.toLowerCase().includes('network') || m.toLowerCase().includes('failed to fetch'),
    message: 'Network error — could not reach the CPCB service. Check your internet connection.',
  },
];

export function getCpcbErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'An unexpected error occurred.';
  const matched = CPCB_ERROR_RULES.find((rule) => rule.match(error.message));
  return matched ? matched.message : 'Failed to load CPCB ground station data. Please retry.';
}

export function getFreshnessBadgeTone(
  freshness: FreshnessValue
): 'emerald' | 'amber' | 'rose' | 'slate' {
  switch (freshness) {
    case 'fresh':
      return 'emerald';
    case 'aging':
      return 'amber';
    case 'stale':
      return 'rose';
    case 'unavailable':
      return 'slate';
  }
}

export function getFreshnessLabel(freshness: FreshnessValue): string {
  switch (freshness) {
    case 'fresh':
      return 'Fresh (< 2 hrs)';
    case 'aging':
      return 'Aging (2–4 hrs)';
    case 'stale':
      return 'Stale (≥ 4 hrs)';
    case 'unavailable':
      return 'Unavailable';
  }
}

export function formatObservationTime(lastUpdate: string): string {
  try {
    const d = new Date(lastUpdate);
    if (Number.isNaN(d.getTime())) return lastUpdate;
    return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });
  } catch {
    return lastUpdate;
  }
}

export function CpcbStationSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="space-y-1.5">
        <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-700" />
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-7 w-28 rounded-lg bg-slate-200 dark:bg-slate-700" />
          ))}
        </div>
      </div>
      <div className="p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
        <div className="flex justify-between">
          <div className="space-y-2">
            <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-700" />
            <div className="h-3 w-72 rounded bg-slate-200 dark:bg-slate-700" />
          </div>
          <div className="h-6 w-24 rounded bg-slate-200 dark:bg-slate-700" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mt-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-700" />
          ))}
        </div>
      </div>
    </div>
  );
}
