import { describe, expect, it } from 'vitest';
import { computeFreshness } from '@/lib/provenance';

describe('computeFreshness', () => {
  const baseMs = Date.parse('2026-11-25T12:00:00.000Z');

  it('returns unavailable when timestamp is null or invalid', () => {
    expect(computeFreshness(null, baseMs)).toBe('unavailable');
    expect(computeFreshness(undefined, baseMs)).toBe('unavailable');
    expect(computeFreshness('not-a-date', baseMs)).toBe('unavailable');
  });

  it('returns fresh within 30 minutes', () => {
    expect(computeFreshness('2026-11-25T11:45:00.000Z', baseMs)).toBe('fresh');
    expect(computeFreshness('2026-11-25T11:30:00.000Z', baseMs)).toBe('fresh');
  });

  it('returns aging between 31 and 90 minutes', () => {
    expect(computeFreshness('2026-11-25T11:15:00.000Z', baseMs)).toBe('aging');
    expect(computeFreshness('2026-11-25T10:30:00.000Z', baseMs)).toBe('aging');
  });

  it('returns stale after 90 minutes', () => {
    expect(computeFreshness('2026-11-25T10:29:00.000Z', baseMs)).toBe('stale');
  });
});
