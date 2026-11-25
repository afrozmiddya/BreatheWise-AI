import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiServiceError, apiFetch } from '@/services/http';
import { GeocodeResponseSchema } from '@/types';
import { searchLocations } from '@/services/geocoding/geocoding.service';

describe('Typed API service contracts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates JSON responses against Zod schema', async () => {
    const payload = {
      results: [
        {
          id: 1,
          name: 'New Delhi',
          latitude: 28.6139,
          longitude: 77.209,
          country: 'India',
          timezone: 'Asia/Kolkata',
        },
      ],
      fetchedAt: '2026-11-25T12:00:00.000Z',
      source: 'open-meteo-geocoding',
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const res = await searchLocations({ query: 'New Delhi' });
    expect(res.results).toHaveLength(1);
    expect(res.results[0].name).toBe('New Delhi');
  });

  it('rejects malformed payloads with SCHEMA_VALIDATION_FAILED', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ unexpected: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    await expect(
      apiFetch({ url: '/api/geocode?name=Delhi', schema: GeocodeResponseSchema })
    ).rejects.toMatchObject({
      name: 'ApiServiceError',
      code: 'SCHEMA_VALIDATION_FAILED',
      status: 502,
    });
  });

  it('maps HTTP errors cleanly into ApiServiceError', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Rate limit exceeded', code: 'RATE_LIMITED' }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      })
    );

    const promise = apiFetch({ url: '/api/geocode?name=Delhi', schema: GeocodeResponseSchema });
    await expect(promise).rejects.toBeInstanceOf(ApiServiceError);
    await expect(promise).rejects.toMatchObject({
      name: 'ApiServiceError',
      code: 'RATE_LIMITED',
      status: 429,
      message: 'Rate limit exceeded',
    });
  });
});
