import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { TEST_CONFIG } from '../helpers/app.js';
import { testPrisma } from '../helpers/prisma.js';

const LIMIT = 3;
const WINDOW_MS = 500;

/** The real app with a small, fast limit so the tests can hit it and wait it out. */
function limitedApp() {
  return createApp({
    prisma: testPrisma,
    config: { ...TEST_CONFIG, authRateLimit: { windowMs: WINDOW_MS, max: LIMIT } },
  });
}

const badLogin = { email: 'nobody@example.com', password: 'wrong-password' };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('auth rate limiting', () => {
  it('allows exactly the configured number of requests, then answers 429 in the standard error shape', async () => {
    const agent = request(limitedApp());

    for (let i = 0; i < LIMIT; i += 1) {
      const response = await agent.post('/api/auth/login').send(badLogin);
      expect(response.status).toBe(401);
    }

    const blocked = await agent.post('/api/auth/login').send(badLogin);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again later.',
        details: [],
      },
    });
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('counts login and register requests against the same limit', async () => {
    const agent = request(limitedApp());

    for (let i = 0; i < LIMIT; i += 1) {
      await agent.post('/api/auth/register').send({});
    }

    const response = await agent.post('/api/auth/login').send(badLogin);
    expect(response.status).toBe(429);
  });

  it('lets requests through again once the window has passed', async () => {
    const agent = request(limitedApp());
    for (let i = 0; i < LIMIT; i += 1) {
      await agent.post('/api/auth/login').send(badLogin);
    }
    expect((await agent.post('/api/auth/login').send(badLogin)).status).toBe(429);

    await sleep(WINDOW_MS + 150);

    expect((await agent.post('/api/auth/login').send(badLogin)).status).toBe(401);
  });

  it('does not limit routes outside /api/auth', async () => {
    const agent = request(limitedApp());
    for (let i = 0; i <= LIMIT; i += 1) {
      await agent.post('/api/auth/login').send(badLogin);
    }

    const response = await agent.get('/api/health');
    expect(response.status).toBe(200);
  });
});
