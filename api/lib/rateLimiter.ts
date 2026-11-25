import type { IncomingMessage } from 'node:http';

/**
 * ARCHITECTURAL NOTICE — SERVERLESS RATE LIMITING BOUNDARY:
 *
 * In serverless environments (e.g. Vercel Functions / AWS Lambda), execution contexts
 * are ephemeral and scale across multiple distinct worker instances.
 * This in-memory sliding-window limiter enforces a per-instance request cap (e.g., 60 req/min).
 * It reliably catches rapid single-connection hammering and local dev abuse.
 *
 * NOTE: For globally coordinated multi-region DDoS protection across all instances,
 * a distributed edge store (such as Upstash Redis or Cloudflare Turnstile/WAF) is recommended
 * for high-volume enterprise production.
 */

interface RateLimitRecord {
  timestamps: number[];
}

const clientHistory = new Map<string, RateLimitRecord>();

// Clean up stale IP records every 5 minutes to prevent memory leaks in warm instances
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanupStaleRecords(windowMs: number): void {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;

  for (const [ip, record] of clientHistory.entries()) {
    record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);
    if (record.timestamps.length === 0) {
      clientHistory.delete(ip);
    }
  }
}

export interface RateLimitOptions {
  windowMs?: number;
  maxRequests?: number;
}

export function checkRateLimit(
  req: IncomingMessage,
  options: RateLimitOptions = {}
): { allowed: boolean; remaining: number; resetMs: number } {
  const windowMs = options.windowMs ?? 60_000; // 1 minute
  const maxRequests = options.maxRequests ?? 60; // 60 requests per minute

  cleanupStaleRecords(windowMs);

  // Extract client IP (respecting standard forward headers in reverse proxies)
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.socket.remoteAddress || '127.0.0.1';

  const now = Date.now();
  const record = clientHistory.get(ip) ?? { timestamps: [] };

  // Filter timestamps within current sliding window
  record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);

  if (record.timestamps.length >= maxRequests) {
    const oldest = record.timestamps[0];
    const resetMs = Math.max(0, oldest + windowMs - now);
    return {
      allowed: false,
      remaining: 0,
      resetMs,
    };
  }

  record.timestamps.push(now);
  clientHistory.set(ip, record);

  return {
    allowed: true,
    remaining: maxRequests - record.timestamps.length,
    resetMs: windowMs,
  };
}
