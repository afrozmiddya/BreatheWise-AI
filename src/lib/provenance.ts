import type { FreshnessStatus } from '@/types';

/**
 * Evaluates data freshness based on retrieval timestamp age.
 * - fresh: <= 30 minutes
 * - aging: 31 to 90 minutes
 * - stale: > 90 minutes
 */
export function computeFreshness(
  fetchedAtIso: string | null | undefined,
  nowMs: number = Date.now()
): FreshnessStatus {
  if (!fetchedAtIso) return 'unavailable';
  const parsed = Date.parse(fetchedAtIso);
  if (Number.isNaN(parsed)) return 'unavailable';

  const ageMinutes = (nowMs - parsed) / 60_000;
  if (ageMinutes < 0) return 'fresh';
  if (ageMinutes <= 30) return 'fresh';
  if (ageMinutes <= 90) return 'aging';
  return 'stale';
}

export function formatTimestampLabel(isoOrLocal: string | null | undefined): string {
  if (!isoOrLocal) return 'Timestamp unavailable';
  const date = new Date(isoOrLocal);
  if (Number.isNaN(date.getTime())) return isoOrLocal;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
