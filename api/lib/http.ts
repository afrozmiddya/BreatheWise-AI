import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { sendError } from './cors.ts';
import { checkRateLimit } from './rateLimiter.ts';

/**
 * Normalizes blank query-string coordinate inputs to `undefined` before numeric coercion.
 */
function preprocessCoordinate(val: unknown): unknown {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'string' && val.trim() === '') return undefined;
  return val;
}

/**
 * Creates a required finite coordinate Zod schema bounded to `[min, max]`.
 */
export function requiredCoord(min: number, max: number) {
  return z.preprocess(preprocessCoordinate, z.coerce.number().finite().min(min).max(max));
}

/**
 * Creates an optional finite coordinate Zod schema bounded to `[min, max]`.
 */
export function optionalCoord(min: number, max: number) {
  return z.preprocess(
    preprocessCoordinate,
    z.coerce.number().finite().min(min).max(max).optional()
  );
}

/**
 * Classifies observation freshness relative to the current wall-clock time.
 */
export function calculateFreshness(
  timestamp: string | null | undefined
): 'fresh' | 'aging' | 'stale' | 'unavailable' {
  if (!timestamp) return 'unavailable';
  const parsedTime = new Date(timestamp).getTime();
  if (Number.isNaN(parsedTime)) return 'unavailable';

  const diffHours = (Date.now() - parsedTime) / (1000 * 60 * 60);
  if (diffHours <= 2) return 'fresh';
  if (diffHours <= 6) return 'aging';
  return 'stale';
}

export interface RequestGuardOptions {
  method: 'GET' | 'POST';
  rateLimitMessage?: string;
  maxRequests?: number;
  windowMs?: number;
}

/**
 * Validates HTTP method and enforces per-instance sliding-window rate limits.
 * Returns `true` when the request may proceed; sends an error response and returns `false` otherwise.
 */
export function guardRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: RequestGuardOptions
): boolean {
  if (req.method !== options.method) {
    sendError(res, 405, `Method not allowed. Use ${options.method}.`);
    return false;
  }

  const rate = checkRateLimit(req, {
    maxRequests: options.maxRequests ?? 60,
    windowMs: options.windowMs ?? 60_000,
  });

  if (!rate.allowed) {
    sendError(
      res,
      429,
      options.rateLimitMessage ?? 'Rate limit exceeded. Please wait before making more requests.',
      { resetMs: rate.resetMs }
    );
    return false;
  }

  return true;
}

/**
 * Reads and parses a bounded JSON request body from a Node `IncomingMessage`.
 */
export async function readJsonBody(req: IncomingMessage, maxBytes = 32_768): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : (chunk as Buffer);
    totalBytes += buffer.length;
    if (totalBytes > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buffer);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    throw new Error('EMPTY_BODY');
  }

  return JSON.parse(raw) as unknown;
}
