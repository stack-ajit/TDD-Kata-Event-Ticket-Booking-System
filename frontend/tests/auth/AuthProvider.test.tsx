import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';
import { AuthProvider, SESSION_EXPIRED_MESSAGE, useAuth } from '../../src/auth/AuthProvider';
import {
  ADMIN,
  API,
  SESSION_KEY,
  USER,
  errorBody,
  expiredOn,
  loginOk,
  saveSession,
} from '../helpers/fixtures';
import { server } from '../msw/server';

function setup() {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useAuth(), { wrapper }) };
}

const stored = () => localStorage.getItem(SESSION_KEY);

describe('AuthProvider', () => {
  it('starts logged out when nothing is saved', () => {
    const { result } = setup();

    expect(result.current.user).toBeNull();
    expect(result.current.isAdmin).toBe(false);
    expect(result.current.notice).toBeNull();
  });

  it('logs in: posts the credentials, saves the session and exposes the user', async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/api/auth/login`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: USER, token: 'token-user' });
      }),
    );
    const { result } = setup();

    await act(() => result.current.login({ email: USER.email, password: 'pw-123456' }));

    expect(body).toEqual({ email: USER.email, password: 'pw-123456' });
    expect(result.current.user).toEqual(USER);
    expect(result.current.isAdmin).toBe(false);
    expect(JSON.parse(stored()!)).toEqual({ token: 'token-user', user: USER });
  });

  it('marks an admin as admin', async () => {
    server.use(loginOk(ADMIN, 'token-admin'));
    const { result } = setup();

    await act(() => result.current.login({ email: ADMIN.email, password: 'pw' }));

    expect(result.current.isAdmin).toBe(true);
  });

  it('rejects a wrong password with the API error and stays logged out, with no expiry notice', async () => {
    server.use(
      http.post(`${API}/api/auth/login`, () =>
        HttpResponse.json(errorBody('INVALID_CREDENTIALS', 'Email or password is incorrect.'), {
          status: 401,
        }),
      ),
    );
    const { result } = setup();

    let error: unknown;
    await act(async () => {
      error = await result.current.login({ email: USER.email, password: 'wrong' }).catch((e) => e);
    });

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(result.current.user).toBeNull();
    expect(result.current.notice).toBeNull();
    expect(stored()).toBeNull();
  });

  it('registers and is logged in straight away', async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/api/auth/register`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ user: USER, token: 'token-new' }, { status: 201 });
      }),
    );
    const { result } = setup();

    await act(() =>
      result.current.register({ name: USER.name, email: USER.email, password: 'pw-123456' }),
    );

    expect(body).toEqual({ name: USER.name, email: USER.email, password: 'pw-123456' });
    expect(result.current.user).toEqual(USER);
    expect(JSON.parse(stored()!).token).toBe('token-new');
  });

  it('restores a saved session after a page reload', () => {
    saveSession({ token: 'token-admin', user: ADMIN });

    const { result } = setup();

    expect(result.current.user).toEqual(ADMIN);
    expect(result.current.isAdmin).toBe(true);
  });

  it('sends the saved token on API calls', async () => {
    saveSession({ token: 'token-user', user: USER });
    let auth: string | null = null;
    server.use(
      http.get(`${API}/api/bookings/me`, ({ request }) => {
        auth = request.headers.get('authorization');
        return HttpResponse.json({ data: [] });
      }),
    );
    const { result } = setup();

    await result.current.api.get('/api/bookings/me');

    expect(auth).toBe('Bearer token-user');
  });

  it.each([
    ['not JSON', '{oops'],
    ['missing the token', JSON.stringify({ user: USER })],
    ['an unknown role', JSON.stringify({ token: 't', user: { ...USER, role: 'superuser' } })],
    ['a user without an id', JSON.stringify({ token: 't', user: { ...USER, id: undefined } })],
    ['null', 'null'],
  ])('ignores and removes a saved session that is %s', (_label, raw) => {
    localStorage.setItem(SESSION_KEY, raw);

    const { result } = setup();

    expect(result.current.user).toBeNull();
    expect(stored()).toBeNull();
  });

  it('logs out: clears the user, the saved session and cached data', async () => {
    saveSession({ token: 'token-user', user: USER });
    const { result, queryClient } = setup();
    queryClient.setQueryData(['bookings'], ['cached']);

    act(() => result.current.logout());

    expect(result.current.user).toBeNull();
    expect(stored()).toBeNull();
    expect(queryClient.getQueryData(['bookings'])).toBeUndefined();
    expect(result.current.notice).toBeNull();
  });

  it('ends the session with the expiry notice when an authenticated call gets 401', async () => {
    saveSession({ token: 'token-user', user: USER });
    server.use(expiredOn('/api/bookings/me'));
    const { result, queryClient } = setup();
    queryClient.setQueryData(['bookings'], ['cached']);

    await act(() => result.current.api.get('/api/bookings/me').catch(() => undefined));

    expect(result.current.user).toBeNull();
    expect(stored()).toBeNull();
    expect(result.current.notice).toBe(SESSION_EXPIRED_MESSAGE);
    expect(SESSION_EXPIRED_MESSAGE).toBe('Your session has expired. Please log in again.');
    expect(queryClient.getQueryData(['bookings'])).toBeUndefined();
  });

  it('handles several 401s at once as one expiry', async () => {
    saveSession({ token: 'token-user', user: USER });
    server.use(expiredOn('/api/bookings/me'));
    const { result } = setup();

    await act(() =>
      Promise.all([1, 2, 3].map(() => result.current.api.get('/api/bookings/me').catch(() => 0))),
    );

    expect(result.current.user).toBeNull();
    expect(result.current.notice).toBe(SESSION_EXPIRED_MESSAGE);
  });

  it('does not end a new session because of a late 401 for the old token', async () => {
    saveSession({ token: 'old-token', user: USER });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.get(`${API}/api/bookings/me`, async () => {
        await gate;
        return HttpResponse.json(errorBody('UNAUTHENTICATED', 'Invalid or expired token.'), {
          status: 401,
        });
      }),
      loginOk(ADMIN, 'new-token'),
    );
    const { result } = setup();

    const late = result.current.api.get('/api/bookings/me').catch(() => undefined);
    act(() => result.current.logout());
    await act(() => result.current.login({ email: ADMIN.email, password: 'pw' }));
    release();
    await act(() => late);

    expect(result.current.user).toEqual(ADMIN);
    expect(result.current.notice).toBeNull();
    expect(JSON.parse(stored()!).token).toBe('new-token');
  });

  it('clears the notice on request', async () => {
    saveSession({ token: 'token-user', user: USER });
    server.use(expiredOn('/api/bookings/me'));
    const { result } = setup();

    await act(() => result.current.api.get('/api/bookings/me').catch(() => undefined));
    expect(result.current.notice).toBe(SESSION_EXPIRED_MESSAGE);
    act(() => result.current.clearNotice());

    expect(result.current.notice).toBeNull();
  });

  it('clears the notice on the next successful login', async () => {
    saveSession({ token: 'token-user', user: USER });
    server.use(expiredOn('/api/bookings/me'), loginOk());
    const { result } = setup();

    await act(() => result.current.api.get('/api/bookings/me').catch(() => undefined));
    await act(() => result.current.login({ email: USER.email, password: 'pw' }));

    await waitFor(() => expect(result.current.user).toEqual(USER));
    expect(result.current.notice).toBeNull();
  });
});
