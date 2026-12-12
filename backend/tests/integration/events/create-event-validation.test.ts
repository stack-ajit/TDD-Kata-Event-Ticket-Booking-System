import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { eventBody } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp();
let token: string;

function createEvent(body: Record<string, unknown>) {
  return request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send(body);
}

async function eventCount(): Promise<number> {
  const { rows } = await testPool.query<{ n: number }>('SELECT count(*)::int AS n FROM events');
  return rows[0]!.n;
}

const oneSecondAgo = () => new Date(Date.now() - 1000).toISOString();

describe('POST /api/events validation (EVT-01, BR-01)', () => {
  beforeAll(async () => {
    token = await adminToken();
  });
  beforeEach(resetDatabase);
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it.each([
    ['code', 'missing', undefined],
    ['code', 'too short (2)', 'AB'],
    ['code', 'too long (33)', 'A'.repeat(33)],
    ['code', 'containing a space', 'ROCK 2099'],
    ['code', 'containing an underscore', 'ROCK_2099'],
    ['code', 'blank', '   '],
    ['name', 'missing', undefined],
    ['name', 'blank', '   '],
    ['name', 'longer than 150 characters', 'n'.repeat(151)],
    ['venue', 'missing', undefined],
    ['venue', 'blank', '   '],
    ['venue', 'longer than 150 characters', 'v'.repeat(151)],
    ['category', 'missing', undefined],
    ['category', 'not a supported category', 'opera'],
    ['startsAt', 'missing', undefined],
    ['startsAt', 'not a date', 'next friday'],
    ['startsAt', 'a date without a time', '2099-06-15'],
    ['startsAt', 'in the past', '2020-01-01T10:00:00.000Z'],
    ['priceCents', 'missing', undefined],
    ['priceCents', 'negative', -1],
    ['priceCents', 'above 10,000,000', 10_000_001],
    ['priceCents', 'a fraction', 1.5],
    ['priceCents', 'a string', '100'],
    ['seatsAvailable', 'missing', undefined],
    ['seatsAvailable', 'negative', -1],
    ['seatsAvailable', 'above 100,000', 100_001],
    ['seatsAvailable', 'a fraction', 2.5],
  ])('returns 400 when %s is %s, and stores nothing', async (field, _label, value) => {
    const response = await createEvent(eventBody({ [field]: value }));

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([{ field, message: expect.any(String) }]),
    );
    expect(await eventCount()).toBe(0);
  });

  it('returns 400 for a start time that has just passed', async () => {
    const response = await createEvent(eventBody({ startsAt: oneSecondAgo() }));

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([{ field: 'startsAt', message: expect.any(String) }]),
    );
  });

  it('rejects unknown fields such as isSoldOut, naming each one', async () => {
    const response = await createEvent({ ...eventBody(), isSoldOut: true, id: 'mine' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'isSoldOut', message: expect.any(String) },
        { field: 'id', message: expect.any(String) },
      ]),
    );
    expect(await eventCount()).toBe(0);
  });

  it('accepts every boundary value the database allows', async () => {
    const response = await createEvent(
      eventBody({
        code: 'A-1',
        name: 'n'.repeat(150),
        venue: 'v'.repeat(150),
        priceCents: 10_000_000,
        seatsAvailable: 100_000,
      }),
    );
    expect(response.status).toBe(201);

    const longCode = await createEvent(eventBody({ code: 'B'.repeat(32) }));
    expect(longCode.status).toBe(201);
  });

  it.each(['concert', 'conference', 'sports', 'theatre', 'other'])(
    'accepts the category %s',
    async (category) => {
      const response = await createEvent(eventBody({ code: `CAT-${category}`, category }));
      expect(response.status).toBe(201);
    },
  );

  describe('duplicate codes (BR-01)', () => {
    it('returns 409 EVENT_CODE_TAKEN when the code is already used', async () => {
      await createEvent(eventBody()).expect(201);

      const response = await createEvent(eventBody({ name: 'Another Night' }));

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: { code: 'EVENT_CODE_TAKEN', message: expect.any(String), details: [] },
      });
      expect(await eventCount()).toBe(1);
    });

    it('treats codes that differ only in case as the same code', async () => {
      await createEvent(eventBody({ code: 'ROCK-2099-01' })).expect(201);

      const response = await createEvent(eventBody({ code: 'rock-2099-01' }));

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('EVENT_CODE_TAKEN');
    });
  });
});
