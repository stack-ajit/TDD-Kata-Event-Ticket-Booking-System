import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient, resolveApiUrl } from '../../src/api/client';
import { server } from '../msw/server';

const BASE = 'http://api.test';

function client(token: string | null = null, onUnauthorized = vi.fn()) {
  return {
    api: createApiClient({ baseUrl: BASE, getToken: () => token, onUnauthorized }),
    onUnauthorized,
  };
}

const errorBody = (code: string, message: string, details: unknown[] = []) => ({
  error: { code, message, details },
});

describe('resolveApiUrl', () => {
  it('defaults to http://localhost:4000 when VITE_API_URL is not set', () => {
    expect(resolveApiUrl(undefined)).toBe('http://localhost:4000');
    expect(resolveApiUrl('  ')).toBe('http://localhost:4000');
  });

  it('uses the given URL without a trailing slash', () => {
    expect(resolveApiUrl('https://api.example.com/')).toBe('https://api.example.com');
  });

  it('is what the app uses in tests (VITE_API_URL=http://api.test)', () => {
    expect(resolveApiUrl(import.meta.env.VITE_API_URL)).toBe(BASE);
  });
});

describe('createApiClient', () => {
  it('sends a JSON body to the base URL and returns the parsed JSON', async () => {
    let seen: { contentType: string | null; body: unknown } | undefined;
    server.use(
      http.post(`${BASE}/api/auth/login`, async ({ request }) => {
        seen = { contentType: request.headers.get('content-type'), body: await request.json() };
        return HttpResponse.json({ ok: true });
      }),
    );

    const result = await client().api.post('/api/auth/login', { email: 'a@example.com' });

    expect(result).toEqual({ ok: true });
    expect(seen).toEqual({ contentType: 'application/json', body: { email: 'a@example.com' } });
  });

  it('sends the token as a bearer header when there is one', async () => {
    let auth: string | null = 'unset';
    server.use(
      http.get(`${BASE}/api/bookings/me`, ({ request }) => {
        auth = request.headers.get('authorization');
        return HttpResponse.json({ data: [] });
      }),
    );

    await client('tok-123').api.get('/api/bookings/me');

    expect(auth).toBe('Bearer tok-123');
  });

  it('sends no Authorization header without a token', async () => {
    let auth: string | null = 'unset';
    server.use(
      http.get(`${BASE}/api/health`, ({ request }) => {
        auth = request.headers.get('authorization');
        return HttpResponse.json({ status: 'ok' });
      }),
    );

    await client().api.get('/api/health');

    expect(auth).toBeNull();
  });

  it('returns undefined for 204 No Content', async () => {
    server.use(http.delete(`${BASE}/api/events/1`, () => new HttpResponse(null, { status: 204 })));

    await expect(client('t').api.delete('/api/events/1')).resolves.toBeUndefined();
  });

  it('throws an ApiError with the server’s status, code, message and field details', async () => {
    const details = [{ field: 'email', message: 'Email must be a valid email address.' }];
    server.use(
      http.post(`${BASE}/api/auth/register`, () =>
        HttpResponse.json(errorBody('VALIDATION_ERROR', 'Request is invalid.', details), {
          status: 400,
        }),
      ),
    );

    const error = await client()
      .api.post('/api/auth/register', {})
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request is invalid.',
      details,
    });
  });

  it('throws a generic ApiError when an error response is not our JSON shape', async () => {
    server.use(
      http.get(`${BASE}/api/health`, () => new HttpResponse('Bad gateway', { status: 502 })),
    );

    const error = await client()
      .api.get('/api/health')
      .catch((e: unknown) => e);

    expect(error).toMatchObject({
      status: 502,
      code: 'UNKNOWN_ERROR',
      message: 'Something went wrong. Please try again.',
      details: [],
    });
  });

  it('throws NETWORK_ERROR when the server cannot be reached', async () => {
    server.use(http.get(`${BASE}/api/health`, () => HttpResponse.error()));

    const error = await client()
      .api.get('/api/health')
      .catch((e: unknown) => e);

    expect(error).toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Check your connection and try again.',
    });
  });

  it('reports a 401 on a request that sent a token, passing that token', async () => {
    server.use(
      http.get(`${BASE}/api/bookings/me`, () =>
        HttpResponse.json(errorBody('UNAUTHENTICATED', 'Invalid or expired token.'), {
          status: 401,
        }),
      ),
    );
    const { api, onUnauthorized } = client('old-token');

    const error = await api.get('/api/bookings/me').catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(onUnauthorized).toHaveBeenCalledExactlyOnceWith('old-token');
  });

  it('does not treat a 401 without a token (a wrong password) as an expired session', async () => {
    server.use(
      http.post(`${BASE}/api/auth/login`, () =>
        HttpResponse.json(errorBody('INVALID_CREDENTIALS', 'Email or password is incorrect.'), {
          status: 401,
        }),
      ),
    );
    const { api, onUnauthorized } = client(null);

    const error = await api.post('/api/auth/login', {}).catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
