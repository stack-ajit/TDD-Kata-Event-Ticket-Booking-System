import { SignJWT } from 'jose';
import type request from 'supertest';
import { expect, it } from 'vitest';
import { createJwtTokenService } from '../../src/lib/tokens.js';
import { TEST_CONFIG } from './app.js';
import { testPool } from './db.js';

const tokens = createJwtTokenService(TEST_CONFIG.jwtSecret, TEST_CONFIG.jwtExpiresInSeconds);

export const USER_ID = '7a1f6a0e-2a4b-4c39-9d6e-1f1f3f0f2a11';
export const ADMIN_ID = 'b3c9e0d2-5f4a-4e8b-8a7c-2d2d4e1e3b22';

/** A valid token for a normal user. */
export const userToken = () => tokens.sign({ id: USER_ID, role: 'user' });
/** A valid token for an admin. */
export const adminToken = () => tokens.sign({ id: ADMIN_ID, role: 'admin' });

/** An admin token whose expiry is in the past, correctly signed. */
async function expiredAdminToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(ADMIN_ID)
    .setIssuedAt(now - 7200)
    .setExpirationTime(now - 3600)
    .sign(new TextEncoder().encode(TEST_CONFIG.jwtSecret));
}

/** An admin token signed with the wrong secret (a forgery). */
function forgedAdminToken(): Promise<string> {
  return createJwtTokenService('a-different-secret-that-is-long-enough!!', 3600).sign({
    id: ADMIN_ID,
    role: 'admin',
  });
}

type Send = (token?: string) => Promise<request.Response>;

function expectError(response: request.Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.body).toEqual({ error: { code, message: expect.any(String), details: [] } });
}

async function eventsSnapshot() {
  const { rows } = await testPool.query('SELECT * FROM events ORDER BY id');
  return rows;
}

/**
 * The authorization half of the four-way check for an admin route: no token
 * and invalid tokens get 401, a normal user gets 403, and none of them change
 * the events table. Each route adds its own "admin succeeds" test.
 */
export function itRejectsNonAdmins(send: Send): void {
  it('returns 401 without a token, and changes nothing', async () => {
    const before = await eventsSnapshot();
    expectError(await send(), 401, 'UNAUTHENTICATED');
    expect(await eventsSnapshot()).toEqual(before);
  });

  it.each([
    ['a malformed token', async () => 'not-a-jwt'],
    ['an expired admin token', expiredAdminToken],
    ['an admin token signed with another secret', forgedAdminToken],
  ])('returns 401 for %s, and changes nothing', async (_label, makeToken) => {
    const before = await eventsSnapshot();
    expectError(await send(await makeToken()), 401, 'UNAUTHENTICATED');
    expect(await eventsSnapshot()).toEqual(before);
  });

  it('returns 403 for a valid normal-user token, and changes nothing', async () => {
    const before = await eventsSnapshot();
    expectError(await send(await userToken()), 403, 'FORBIDDEN');
    expect(await eventsSnapshot()).toEqual(before);
  });
}

/**
 * Creates the users behind userToken() and adminToken(), for routes that
 * write rows referencing the caller (bookings need a real user_id).
 */
export async function insertTokenUsers(): Promise<void> {
  await testPool.query(
    `INSERT INTO users (id, name, email, password_hash, role) VALUES
       ($1, 'Test User', 'user@example.com', 'hash', 'user'),
       ($2, 'Test Admin', 'admin@example.com', 'hash', 'admin')`,
    [USER_ID, ADMIN_ID],
  );
}
