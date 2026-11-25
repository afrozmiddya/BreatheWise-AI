export interface LoadingStateProps {
  label?: string;
  rows?: number;
}

export function LoadingState({
  label = 'Loading environmental data...',
  rows = 3,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="surface-card rounded-2xl p-5 space-y-4"
    >
      <div className="flex items-center gap-3">
        <div className="h-4 w-4 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
      </div>
      <div className="space-y-2.5" aria-hidden="true">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="h-4 rounded-lg bg-slate-200 dark:bg-slate-800/80 animate-pulse"
            style={{ width: `${Math.max(45, 95 - idx * 18)}%` }}
          />
        ))}
      </div>
    </div>
  );
}
