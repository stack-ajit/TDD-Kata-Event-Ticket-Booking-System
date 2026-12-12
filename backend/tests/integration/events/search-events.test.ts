import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken, userToken } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const DAY = 86_400;
const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000).toISOString();

const app = createTestApp({ clock: () => NOW });
let token: string;

function search(query: Record<string, string> = {}, auth: string | undefined = token) {
  const req = request(app).get('/api/events/search').query(query);
  if (auth) req.set('Authorization', `Bearer ${auth}`);
  return req;
}

async function codes(query: Record<string, string>): Promise<string[]> {
  const response = await search(query);
  expect(response.status).toBe(200);
  return response.body.data.map((event: { code: string }) => event.code);
}

/** Upcoming events, soonest first, plus one past event that must never appear. */
const UPCOMING = ['ROCK-A', 'JAZZ-B', 'TECH-C', 'FOOT-D', 'PCT-F', 'WILD-G'];

describe('GET /api/events/search (API-05)', () => {
  beforeAll(async () => {
    token = await userToken();
    await resetDatabase();
    const events = [
      ['ROCK-A', 'Rock Night', 'NSCI Dome', 'concert', DAY, 150_000],
      ['JAZZ-B', 'Jazz Evening', 'Blue Frog', 'concert', 2 * DAY, 75_000],
      ['TECH-C', 'Tech Summit', 'NSCI Dome', 'conference', 3 * DAY, 500_000],
      ['FOOT-D', 'Football Final', 'Wankhede Stadium', 'sports', 4 * DAY, 0],
      ['PCT-F', '100% Live', 'Hall_7', 'theatre', 5 * DAY, 1_000],
      ['WILD-G', '1000 Live', 'Hall77', 'other', 6 * DAY, 1_000],
      ['OLD-E', 'Rock Classics', 'NSCI Dome', 'concert', -DAY, 150_000],
    ] as const;
    for (const [code, name, venue, category, offset, price] of events) {
      await insertEvent({
        code,
        name,
        venue,
        category,
        starts_at: at(offset),
        price_cents: price,
      });
    }
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('with no filters, returns every upcoming event, soonest first', async () => {
    expect(await codes({})).toEqual(UPCOMING);
  });

  describe('each filter on its own', () => {
    it('q matches part of the name, ignoring case', async () => {
      expect(await codes({ q: 'ROCK' })).toEqual(['ROCK-A']);
      expect(await codes({ q: 'live' })).toEqual(['PCT-F', 'WILD-G']);
    });

    it('venue matches part of the venue, ignoring case', async () => {
      expect(await codes({ venue: 'nsci' })).toEqual(['ROCK-A', 'TECH-C']);
    });

    it('category matches exactly', async () => {
      expect(await codes({ category: 'concert' })).toEqual(['ROCK-A', 'JAZZ-B']);
    });

    it('from and to include events exactly on either end', async () => {
      expect(await codes({ from: at(2 * DAY), to: at(3 * DAY) })).toEqual(['JAZZ-B', 'TECH-C']);
      expect(await codes({ from: at(3 * DAY) })).toEqual(['TECH-C', 'FOOT-D', 'PCT-F', 'WILD-G']);
      expect(await codes({ to: at(DAY) })).toEqual(['ROCK-A']);
    });

    it('minPrice and maxPrice include events exactly on either end', async () => {
      expect(await codes({ minPrice: '75000', maxPrice: '150000' })).toEqual(['ROCK-A', 'JAZZ-B']);
      expect(await codes({ minPrice: '0', maxPrice: '0' })).toEqual(['FOOT-D']);
      expect(await codes({ minPrice: '500000' })).toEqual(['TECH-C']);
    });
  });

  describe('combined filters (AND)', () => {
    it('returns only events matching every filter', async () => {
      expect(await codes({ venue: 'nsci', category: 'conference' })).toEqual(['TECH-C']);
      expect(
        await codes({ q: 'night', venue: 'dome', category: 'concert', maxPrice: '150000' }),
      ).toEqual(['ROCK-A']);
    });

    it('returns an empty list when filters exclude everything', async () => {
      const response = await search({ q: 'rock', category: 'sports' });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ data: [] });
    });
  });

  describe('upcoming only (Q5)', () => {
    it('never returns past events, even when every filter matches them', async () => {
      expect(await codes({ q: 'rock classics' })).toEqual([]);
      expect(await codes({ from: at(-10 * DAY), to: at(DAY), venue: 'nsci' })).toEqual(['ROCK-A']);
    });
  });

  describe('% and _ are literal characters, not wildcards', () => {
    it('treats % in q literally', async () => {
      expect(await codes({ q: '100%' })).toEqual(['PCT-F']);
      expect(await codes({ q: '%' })).toEqual(['PCT-F']);
    });

    it('treats _ in venue literally', async () => {
      expect(await codes({ venue: 'Hall_7' })).toEqual(['PCT-F']);
      expect(await codes({ venue: '_' })).toEqual(['PCT-F']);
    });
  });

  it('ignores filters sent with empty values', async () => {
    expect(
      await codes({
        q: '',
        venue: '  ',
        category: '',
        from: '',
        to: '',
        minPrice: '',
        maxPrice: '',
      }),
    ).toEqual(UPCOMING);
  });

  it('returns each event in the standard shape', async () => {
    const response = await search({ q: 'jazz' });

    expect(response.body.data).toEqual([
      {
        id: expect.any(String),
        code: 'JAZZ-B',
        name: 'Jazz Evening',
        venue: 'Blue Frog',
        category: 'concert',
        startsAt: at(2 * DAY),
        priceCents: 75_000,
        seatsAvailable: 10,
        isSoldOut: false,
        hasStarted: false,
      },
    ]);
  });

  describe('authentication (Q1: login required, any role)', () => {
    it('lets an admin search too', async () => {
      const response = await search({ q: 'rock' }, await adminToken());

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
    });

    it.each([
      ['no token', undefined],
      ['a malformed token', 'not-a-jwt'],
    ])('returns 401 UNAUTHENTICATED with %s', async (_label, auth) => {
      const response = await search({ q: 'rock' }, auth ?? '');

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    });
  });
});
