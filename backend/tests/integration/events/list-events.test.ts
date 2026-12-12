import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken, userToken } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

/** "Now" for these tests. Events are placed around it, to the second. */
const NOW = new Date('2099-01-01T12:00:00.000Z');
const at = (secondsFromNow: number) =>
  new Date(NOW.getTime() + secondsFromNow * 1000).toISOString();

const app = createTestApp({ clock: () => NOW });

function listEvents(token?: string) {
  const req = request(app).get('/api/events');
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req;
}

describe('GET /api/events (API-04)', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('returns only events that start strictly after now, soonest first', async () => {
    await insertEvent({ code: 'LATER', starts_at: at(86_400) });
    await insertEvent({ code: 'PAST', starts_at: at(-1) });
    await insertEvent({ code: 'RIGHT-NOW', starts_at: at(0) });
    await insertEvent({ code: 'SOON', starts_at: at(1) });

    const response = await listEvents(await userToken());

    expect(response.status).toBe(200);
    expect(response.body.data.map((event: { code: string }) => event.code)).toEqual([
      'SOON',
      'LATER',
    ]);
  });

  it('returns each event in the standard shape, with hasStarted false', async () => {
    const id = await insertEvent({
      code: 'SHAPE-1',
      name: 'Shape Test',
      venue: 'Hall 9',
      category: 'sports',
      starts_at: at(3600),
      price_cents: 2500,
      seats_available: 7,
    });

    const response = await listEvents(await userToken());

    expect(response.body).toEqual({
      data: [
        {
          id,
          code: 'SHAPE-1',
          name: 'Shape Test',
          venue: 'Hall 9',
          category: 'sports',
          startsAt: at(3600),
          priceCents: 2500,
          seatsAvailable: 7,
          isSoldOut: false,
          hasStarted: false,
        },
      ],
    });
  });

  it('keeps sold-out upcoming events in the list, marked isSoldOut', async () => {
    await insertEvent({ code: 'SOLD-OUT', starts_at: at(60), seats_available: 0 });
    await insertEvent({ code: 'AVAILABLE', starts_at: at(120), seats_available: 5 });

    const response = await listEvents(await userToken());

    expect(
      response.body.data.map((event: { code: string; isSoldOut: boolean }) => [
        event.code,
        event.isSoldOut,
      ]),
    ).toEqual([
      ['SOLD-OUT', true],
      ['AVAILABLE', false],
    ]);
  });

  it('returns an empty list when nothing is upcoming', async () => {
    await insertEvent({ code: 'PAST', starts_at: at(-3600) });

    const response = await listEvents(await userToken());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: [] });
  });

  describe('authentication (Q1: login required, any role)', () => {
    it('lets an admin list events too', async () => {
      await insertEvent({ code: 'ANY', starts_at: at(60) });

      const response = await listEvents(await adminToken());

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
    });

    it.each([
      ['no token', undefined],
      ['a malformed token', 'not-a-jwt'],
    ])('returns 401 UNAUTHENTICATED with %s', async (_label, token) => {
      const response = await listEvents(token);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: { code: 'UNAUTHENTICATED', message: expect.any(String), details: [] },
      });
    });
  });
});
