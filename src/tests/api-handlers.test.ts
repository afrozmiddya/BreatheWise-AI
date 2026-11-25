import { describe, expect, it } from 'vitest';
import { checkRateLimit } from '../../api/lib/rateLimiter';
import type { IncomingMessage } from 'node:http';

describe('Serverless API Handlers and Rate Limiting', () => {
  it('enforces in-memory sliding-window rate limit', () => {
    const fakeReq = {
      headers: { 'x-forwarded-for': '198.51.100.1' },
      socket: { remoteAddress: '198.51.100.1' },
    } as unknown as IncomingMessage;

    // Fast burst under limit
    for (let i = 0; i < 5; i++) {
      const res = checkRateLimit(fakeReq, { maxRequests: 5, windowMs: 10_000 });
      if (i < 4) {
        expect(res.allowed).toBe(true);
      } else {
        expect(res.allowed).toBe(true);
        expect(res.remaining).toBe(0);
      }
    }

    // 6th request must be blocked
    const blockedRes = checkRateLimit(fakeReq, { maxRequests: 5, windowMs: 10_000 });
    expect(blockedRes.allowed).toBe(false);
    expect(blockedRes.remaining).toBe(0);
    expect(blockedRes.resetMs).toBeGreaterThan(0);
  });

  it('isolates rate limits by client IP', () => {
    const clientA = {
      headers: { 'x-forwarded-for': '203.0.113.10' },
      socket: {},
    } as unknown as IncomingMessage;

    const clientB = {
      headers: { 'x-forwarded-for': '203.0.113.20' },
      socket: {},
    } as unknown as IncomingMessage;

    // Exhaust client A
    for (let i = 0; i < 3; i++) {
      checkRateLimit(clientA, { maxRequests: 3, windowMs: 60_000 });
    }
    expect(checkRateLimit(clientA, { maxRequests: 3, windowMs: 60_000 }).allowed).toBe(false);

    // Client B must still be permitted
    expect(checkRateLimit(clientB, { maxRequests: 3, windowMs: 60_000 }).allowed).toBe(true);
  });
});
