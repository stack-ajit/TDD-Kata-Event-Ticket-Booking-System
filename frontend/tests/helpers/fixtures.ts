import { http, HttpResponse } from 'msw';
import type { Session, User } from '../../src/auth/types';

export const API = 'http://api.test';

export const USER: User = {
  id: '7a1f6a0e-2a4b-4c39-9d6e-1f1f3f0f2a11',
  name: 'Asha Rao',
  email: 'asha@example.com',
  role: 'user',
};

export const ADMIN: User = {
  id: 'b3c9e0d2-5f4a-4e8b-8a7c-2d2d4e1e3b22',
  name: 'Site Admin',
  email: 'admin@example.com',
  role: 'admin',
};

export const SESSION_KEY = 'ticketing.session';

/** Puts a session in localStorage, as if the user had logged in before a reload. */
export function saveSession(session: Session): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export const errorBody = (code: string, message: string, details: unknown[] = []) => ({
  error: { code, message, details },
});

/** POST /api/auth/login answering with this user and token. */
export const loginOk = (user: User = USER, token = 'token-user') =>
  http.post(`${API}/api/auth/login`, () => HttpResponse.json({ user, token }));

/** A GET that answers 401, as an expired token would get (only the first time with once). */
export const expiredOn = (path: string, options: { once?: boolean } = {}) =>
  http.get(
    `${API}${path}`,
    () =>
      HttpResponse.json(errorBody('UNAUTHENTICATED', 'Invalid or expired token.'), {
        status: 401,
      }),
    options,
  );
