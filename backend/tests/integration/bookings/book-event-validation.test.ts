import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { insertTokenUsers, userToken } from '../../helpers/auth.js';
import { bookEvent, bookingRows, seatsOf } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const app = createTestApp({ clock: () => NOW });

describe('POST /api/events/:id/book validation (BR-02, BR-04)', () => {
  let eventId: string;

  beforeEach(async () => {
    await resetDatabase();
    await insertTokenUsers();
    eventId = await insertEvent({ seats_available: 10 });
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  async function expectNothingBooked() {
    expect(await seatsOf(eventId)).toBe(10);
    expect(await bookingRows()).toEqual([]);
  }

  it.each([
    ['a numeric string', { tickets: '2' }],
    ['a decimal', { tickets: 2.5 }],
    ['zero', { tickets: 0 }],
    ['a negative number', { tickets: -1 }],
    ['null', { tickets: null }],
    ['a missing field', {}],
    ['a boolean', { tickets: true }],
    ['more than the 100,000 seat limit', { tickets: 100_001 }],
  ])('returns 400 VALIDATION_ERROR on tickets for %s, and books nothing', async (_label, body) => {
    const response = await bookEvent(app, eventId, await userToken(), body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual([
      { field: 'tickets', message: expect.any(String) },
    ]);
    await expectNothingBooked();
  });

  it('returns 400 for an unknown field, naming it, and books nothing', async () => {
    const response = await bookEvent(app, eventId, await userToken(), {
      tickets: 1,
      unitPriceCents: 1,
    });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { field: 'unitPriceCents', message: 'Unknown field.' },
    ]);
    await expectNothingBooked();
  });

  it('returns 400 for a request with no body, and books nothing', async () => {
    const response = await bookEvent(app, eventId, await userToken());

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    await expectNothingBooked();
  });

  it('returns 400 VALIDATION_ERROR for a malformed event id', async () => {
    const response = await bookEvent(app, 'not-a-uuid', await userToken(), { tickets: 1 });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].field).toBe('id');
    await expectNothingBooked();
  });

  it('returns 404 NOT_FOUND for a well-formed id that does not exist', async () => {
    const response = await bookEvent(
      app,
      '00000000-0000-4000-8000-000000000000',
      await userToken(),
      {
        tickets: 1,
      },
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Event not found.', details: [] },
    });
    await expectNothingBooked();
  });

  it.each([
    ['no token', undefined],
    ['a malformed token', 'not-a-jwt'],
  ])('returns 401 UNAUTHENTICATED with %s, and books nothing', async (_label, token) => {
    const response = await bookEvent(app, eventId, token, { tickets: 1 });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
    await expectNothingBooked();
  });
});
