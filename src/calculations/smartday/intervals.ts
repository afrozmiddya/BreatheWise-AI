import type { FixedCommitment, NormalizedTimestamp, TimeInterval } from './types';

/**
 * Parses "HH:mm" into minutes from midnight (0..1440). Returns null if invalid.
 */
export function parseTimeToMinutes(hhmm: string | undefined): number | null {
  if (!hhmm) return null;
  const match = hhmm.trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h === 24 && m === 0) return 1440;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Formats a minute-of-day integer (0..1440) as "HH:mm".
 */
export function formatMinutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Normalizes any ISO-like timestamp ("Z", explicit "+/-HH:mm" offset, or localized
 * "YYYY-MM-DDTHH:mm") into a consistent target-timezone date, minuteOfDay, and hourKey.
 */
export function normalizeTimestampToTarget(
  isoString: string,
  timezone: string
): NormalizedTimestamp | null {
  if (!isoString) return null;
  const trimmed = isoString.trim();

  const hasExplicitOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  if (hasExplicitOffset) {
    const d = new Date(trimmed);
    if (Number.isNaN(d.getTime())) return null;
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(d);
      const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
      const hour = Number(get('hour')) % 24;
      const minute = Number(get('minute'));
      const dateStr = `${get('year')}-${get('month')}-${get('day')}`;
      return {
        dateStr,
        minuteOfDay: hour * 60 + minute,
        hourKey: `${dateStr}T${String(hour).padStart(2, '0')}`,
      };
    } catch {
      return null;
    }
  }

  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[2]);
  const m = Number(match[3]);
  if (h > 23 || m > 59) return null;
  const dateStr = match[1];
  return {
    dateStr,
    minuteOfDay: h * 60 + m,
    hourKey: `${dateStr}T${String(h).padStart(2, '0')}`,
  };
}

/** Backwards-compatible alias for `normalizeTimestampToTarget`. */
export const extractLocalDateAndMinute = normalizeTimestampToTarget;

/**
 * Merges overlapping or adjacent fixed commitments into sorted non-overlapping blocked intervals.
 */
export function mergeBlockedIntervals(commitments: FixedCommitment[]): TimeInterval[] {
  const raw: Array<{ startMin: number; endMin: number }> = [];
  for (const c of commitments) {
    const startMin = parseTimeToMinutes(c.start);
    const endMin = parseTimeToMinutes(c.end);
    if (startMin === null || endMin === null || endMin <= startMin) continue;
    raw.push({ startMin, endMin });
  }

  if (raw.length === 0) return [];
  raw.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const merged: Array<{ startMin: number; endMin: number }> = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const curr = raw[i];
    const last = merged[merged.length - 1];
    if (curr.startMin <= last.endMin) {
      last.endMin = Math.max(last.endMin, curr.endMin);
    } else {
      merged.push({ ...curr });
    }
  }

  return merged.map((m) => ({
    startMin: m.startMin,
    endMin: m.endMin,
    start: formatMinutesToTime(m.startMin),
    end: formatMinutesToTime(m.endMin),
  }));
}

/**
 * Computes free intervals within `[dayStartMin, dayEndMin]` outside merged blocked intervals.
 */
export function computeFreeIntervals(
  blocked: TimeInterval[],
  dayStartMin: number = 5 * 60,
  dayEndMin: number = 22 * 60
): TimeInterval[] {
  const free: TimeInterval[] = [];
  let cursor = dayStartMin;

  for (const block of blocked) {
    if (block.endMin <= dayStartMin) continue;
    if (block.startMin >= dayEndMin) break;
    if (block.startMin > cursor) {
      free.push({
        startMin: cursor,
        endMin: Math.min(block.startMin, dayEndMin),
        start: formatMinutesToTime(cursor),
        end: formatMinutesToTime(Math.min(block.startMin, dayEndMin)),
      });
    }
    cursor = Math.max(cursor, block.endMin);
  }

  if (cursor < dayEndMin) {
    free.push({
      startMin: cursor,
      endMin: dayEndMin,
      start: formatMinutesToTime(cursor),
      end: formatMinutesToTime(dayEndMin),
    });
  }

  return free;
}
