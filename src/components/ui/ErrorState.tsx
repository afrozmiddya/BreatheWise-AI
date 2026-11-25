import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Card } from './Card';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  title = 'Unable to retrieve data',
  message,
  onRetry,
  retryLabel = 'Retry request',
}: ErrorStateProps) {
  return (
    <Card
      role="alert"
      className="border-rose-500/35 bg-rose-500/[0.06]"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-500">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{message}</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              BreatheWise AI never displays simulated readings when live data is unavailable.
            </p>
          </div>
        </div>
        {onRetry && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            {retryLabel}
          </Button>
        )}
      </div>
    </Card>
  );
}
