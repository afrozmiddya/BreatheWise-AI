import type { ZodType } from 'zod';

export class ApiServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiServiceError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiFetchOptions<T> {
  url: string;
  schema: ZodType<T>;
  method?: 'GET' | 'POST';
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/**
 * Typed HTTP client that enforces timeouts and validates every JSON response
 * with a Zod schema before returning data to UI hooks.
 */
export async function apiFetch<T>({
  url,
  schema,
  method = 'GET',
  body,
  signal,
  timeoutMs = 15_000,
}: ApiFetchOptions<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const response = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!response.ok) {
      let message = `Request failed with status ${response.status}`;
      let code = 'UPSTREAM_ERROR';
      try {
        const errJson = (await response.json()) as { error?: string; code?: string };
        if (errJson.error) message = errJson.error;
        if (errJson.code) code = errJson.code;
      } catch {
        // Keep generic message if response body is not JSON
      }
      throw new ApiServiceError(message, response.status, code);
    }

    const json: unknown = await response.json();
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new ApiServiceError(
        'Received an unexpected response format from the server.',
        502,
        'SCHEMA_VALIDATION_FAILED'
      );
    }

    return parsed.data;
  } catch (error) {
    if (error instanceof ApiServiceError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiServiceError('The request timed out or was cancelled.', 408, 'REQUEST_TIMEOUT');
    }
    throw new ApiServiceError(
      'Network error while reaching the BreatheWise service.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
