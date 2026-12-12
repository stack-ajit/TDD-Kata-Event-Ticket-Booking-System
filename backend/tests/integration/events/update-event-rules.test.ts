import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertBooking, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp();
let token: string;

function updateBody(overrides: Record<string, unknown> = {}) {
  return {
    code: 'SEED-EVENT-01',
    name: 'Seeded Event',
    venue: 'Hall 1',
    category: 'conference',
    startsAt: '2099-09-01T10:00:00.000Z',
    priceCents: 50_000,
    ...overrides,
  };
}

function updateEvent(id: string, body: Record<string, unknown>) {
  return request(app).put(`/api/events/${id}`).set('Authorization', `Bearer ${token}`).send(body);
}

async function eventRow(id: string) {
  const { rows } = await testPool.query('SELECT * FROM events WHERE id = $1', [id]);
  return rows[0];
}

describe('PUT /api/events/:id rules (API-06, BR-01, Q4)', () => {
  let eventId: string;

  beforeAll(async () => {
    token = await adminToken();
  });
  beforeEach(async () => {
    await resetDatabase();
    eventId = await insertEvent({ code: 'SEED-EVENT-01', seats_available: 10 });
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  describe('seats cannot be changed with PUT', () => {
    it.each([[10], [0], [500]])(
      'returns 400 when seatsAvailable (%i) is sent, pointing to add-seats',
      async (seats) => {
        const before = await eventRow(eventId);

        const response = await updateEvent(eventId, updateBody({ seatsAvailable: seats }));

        expect(response.status).toBe(400);
        expect(response.body.error.details).toEqual([
          { field: 'seatsAvailable', message: expect.stringMatching(/add-seats/i) },
        ]);
        expect(await eventRow(eventId)).toEqual(before);
      },
    );
  });

  describe('start time', () => {
    it('returns 400 when moved into the past, and changes nothing', async () => {
      const before = await eventRow(eventId);

      const response = await updateEvent(
        eventId,
        updateBody({ startsAt: '2020-01-01T10:00:00.000Z' }),
      );

      expect(response.status).toBe(400);
      expect(response.body.error.details).toEqual([
        { field: 'startsAt', message: expect.any(String) },
      ]);
      expect(await eventRow(eventId)).toEqual(before);
    });

    it('can be rescheduled to a future time while it has bookings', async () => {
      const confirmed = await insertBooking(eventId, { unitPriceCents: 50_000, tickets: 2 });
      await insertBooking(eventId, { status: 'cancelled' });

      const response = await updateEvent(
        eventId,
        updateBody({ startsAt: '2099-12-31T20:00:00.000Z', priceCents: 99_000 }),
      );

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        startsAt: '2099-12-31T20:00:00.000Z',
        priceCents: 99_000,
        seatsAvailable: 10,
      });
      // Existing bookings keep the price they were booked at.
      const { rows } = await testPool.query(
        'SELECT unit_price_cents, total_price_cents FROM bookings WHERE id = $1',
        [confirmed],
      );
      expect(rows[0]).toEqual({ unit_price_cents: 50_000, total_price_cents: '100000' });
    });

    it('cannot be moved into the past even when it has bookings', async () => {
      await insertBooking(eventId);

      const response = await updateEvent(
        eventId,
        updateBody({ startsAt: '2020-01-01T10:00:00.000Z' }),
      );

      expect(response.status).toBe(400);
    });
  });

  describe('duplicate codes (BR-01)', () => {
    it("returns 409 EVENT_CODE_TAKEN for another event's code, and changes nothing", async () => {
      const otherId = await insertEvent({ code: 'OTHER-EVENT' });
      const before = await eventRow(eventId);
      const otherBefore = await eventRow(otherId);

      const response = await updateEvent(eventId, updateBody({ code: 'OTHER-EVENT' }));

      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        error: { code: 'EVENT_CODE_TAKEN', message: expect.any(String), details: [] },
      });
      expect(await eventRow(eventId)).toEqual(before);
      expect(await eventRow(otherId)).toEqual(otherBefore);
    });

    it('treats a code that differs only in case as taken', async () => {
      await insertEvent({ code: 'OTHER-EVENT' });

      const response = await updateEvent(eventId, updateBody({ code: 'other-event' }));

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('EVENT_CODE_TAKEN');
    });
  });

  describe('validation (same rules as create)', () => {
    it.each([
      ['code', 'ab'],
      ['name', '   '],
      ['venue', 'v'.repeat(151)],
      ['category', 'opera'],
      ['priceCents', 10_000_001],
      ['priceCents', -1],
    ])('returns 400 for an invalid %s', async (field, value) => {
      const response = await updateEvent(eventId, updateBody({ [field]: value }));

      expect(response.status).toBe(400);
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([{ field, message: expect.any(String) }]),
      );
    });

    it.each(['code', 'name', 'venue', 'category', 'startsAt', 'priceCents'])(
      'returns 400 when %s is missing (PUT replaces every editable field)',
      async (field) => {
        const body: Record<string, unknown> = updateBody();
        delete body[field];

        const response = await updateEvent(eventId, body);

        expect(response.status).toBe(400);
        expect(response.body.error.details).toEqual(
          expect.arrayContaining([{ field, message: expect.any(String) }]),
        );
      },
    );

    it('rejects unknown fields such as id', async () => {
      const response = await updateEvent(eventId, { ...updateBody(), id: 'something-else' });

      expect(response.status).toBe(400);
      expect(response.body.error.details).toEqual([{ field: 'id', message: expect.any(String) }]);
    });
  });
});
