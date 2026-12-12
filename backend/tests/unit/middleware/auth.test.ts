import express from 'express';
import { SignJWT } from 'jose';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createJwtTokenService, type TokenService } from '../../../src/lib/tokens.js';
import { authenticate, requireRole } from '../../../src/middleware/auth.js';
import { errorHandler } from '../../../src/middleware/error-handler.js';

const SECRET = 'middleware-test-secret-that-is-long-enough';
const tokens = createJwtTokenService(SECRET, 3600);
const userId = '0ef61c12-4ea6-47ad-8c83-b2fb8e084f18';

/**
 * A test-only app that mounts the real middleware on throwaway routes.
 * Nothing here is added to the production API.
 */
function testApp() {
  const app = express();
  app.get('/private', authenticate(tokens), (req, res) => {
    res.json({ user: req.user });
  });
  app.get('/admin', authenticate(tokens), requireRole('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/role-check-without-authenticate', requireRole('admin'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

const app = testApp();
const userToken = () => tokens.sign({ id: userId, role: 'user' });
const adminToken = () => tokens.sign({ id: userId, role: 'admin' });

function expectError(response: request.Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.body).toEqual({ error: { code, message: expect.any(String), details: [] } });
}

describe('authenticate', () => {
  it('lets a valid Bearer token through and exposes req.user', async () => {
    const response = await request(app)
      .get('/private')
      .set('Authorization', `Bearer ${await userToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({ id: userId, role: 'user' });
  });

  it('accepts the Bearer scheme in any letter case', async () => {
    const response = await request(app)
      .get('/private')
      .set('Authorization', `bearer ${await userToken()}`);

    expect(response.status).toBe(200);
  });

  it('returns 401 UNAUTHENTICATED with no Authorization header', async () => {
    expectError(await request(app).get('/private'), 401, 'UNAUTHENTICATED');
  });

  it.each([
    ['a non-Bearer scheme', 'Basic dXNlcjpwYXNz'],
    ['Bearer with no token', 'Bearer'],
    ['Bearer with only spaces', 'Bearer    '],
    ['an invalid token', 'Bearer not-a-real-token'],
  ])('returns 401 for %s', async (_label, header) => {
    const response = await request(app).get('/private').set('Authorization', header);

    expectError(response, 401, 'UNAUTHENTICATED');
  });

  it('returns 401 for an expired token', async () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    const expired = await new SignJWT({ role: 'user' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt(past - 3600)
      .setExpirationTime(past)
      .sign(new TextEncoder().encode(SECRET));

    const response = await request(app).get('/private').set('Authorization', `Bearer ${expired}`);

    expectError(response, 401, 'UNAUTHENTICATED');
    expect(response.body.error.message).toBe('Invalid or expired token.');
  });
});

describe('requireRole("admin")', () => {
  it('lets an admin through', async () => {
    const response = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${await adminToken()}`);

    expect(response.status).toBe(200);
  });

  it('returns 403 FORBIDDEN for a valid token without the admin role', async () => {
    const response = await request(app)
      .get('/admin')
      .set('Authorization', `Bearer ${await userToken()}`);

    expectError(response, 403, 'FORBIDDEN');
  });

  it('returns 401, not 403, when the token is missing or invalid on an admin route', async () => {
    expectError(await request(app).get('/admin'), 401, 'UNAUTHENTICATED');
    expectError(
      await request(app).get('/admin').set('Authorization', 'Bearer forged'),
      401,
      'UNAUTHENTICATED',
    );
  });

  it('returns 401 if it ever runs without authenticate before it', async () => {
    expectError(await request(app).get('/role-check-without-authenticate'), 401, 'UNAUTHENTICATED');
  });
});

describe('authenticate when the token service fails unexpectedly', () => {
  it('passes the error on as a 500 instead of calling it a bad token', async () => {
    const broken: TokenService = {
      sign: vi.fn(),
      verify: vi.fn().mockRejectedValue(new Error('key store unavailable')),
    };
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const brokenApp = express();
    brokenApp.get('/private', authenticate(broken), (_req, res) => {
      res.json({ ok: true });
    });
    brokenApp.use(errorHandler);

    const response = await request(brokenApp).get('/private').set('Authorization', 'Bearer x.y.z');

    expectError(response, 500, 'INTERNAL_ERROR');
    errorSpy.mockRestore();
  });
});
