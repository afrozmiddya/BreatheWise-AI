import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ApiResponseEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: string;
  details?: unknown;
  meta?: {
    timestamp: string;
    durationMs?: number;
  };
}

export function setApiHeaders(res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
}

export function sendJson<T>(res: ServerResponse, statusCode: number, data: T): void {
  setApiHeaders(res);
  res.statusCode = statusCode;
  res.end(JSON.stringify(data));
}

export function sendError(
  res: ServerResponse,
  statusCode: number,
  errorMessage: string,
  details?: unknown
): void {
  setApiHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = statusCode;
  res.end(
    JSON.stringify({
      error: errorMessage,
      details: details ?? null,
      timestamp: new Date().toISOString(),
    })
  );
}

export function parseQueryParams(req: IncomingMessage): URLSearchParams {
  const host = req.headers.host || 'localhost';
  const url = new URL(req.url || '/', `http://${host}`);
  return url.searchParams;
}
