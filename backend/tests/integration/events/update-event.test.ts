import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken, itRejectsNonAdmins } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp();
const NEW_START = '2099-09-01T10:00:00.000Z';

/** A valid PUT body: every editable field, no seats. */
function updateBody(overrides: Record<string, unknown> = {}) {
  return {
    code: 'JAZZ-2099-09',
    name: 'Jazz Evening',
    venue: 'Blue Frog',
    category: 'concert',
    startsAt: NEW_START,
    priceCents: 75_000,
    ...overrides,
  };
}

function updateEvent(id: string, body: Record<string, unknown>, token?: string) {
  const req = request(app).put(`/api/events/${id}`);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req.send(body);
}

describe('PUT /api/events/:id (API-06)', () => {
  let eventId: string;

  beforeEach(async () => {
    await resetDatabase();
    eventId = await insertEvent({ code: 'SEED-EVENT-01', seats_available: 10 });
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('lets an admin update every editable field: 200 with the updated event', async () => {
    const response = await updateEvent(eventId, updateBody(), await adminToken());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: eventId,
      code: 'JAZZ-2099-09',
      name: 'Jazz Evening',
      venue: 'Blue Frog',
      category: 'concert',
      startsAt: NEW_START,
      priceCents: 75_000,
      seatsAvailable: 10,
      isSoldOut: false,
      hasStarted: false,
    });
    const { rows } = await testPool.query('SELECT * FROM events WHERE id = $1', [eventId]);
    expect(rows[0]).toMatchObject({
      code: 'JAZZ-2099-09',
      name: 'Jazz Evening',
      price_cents: 75_000,
      seats_available: 10,
    });
  });

  it('allows an event to keep its own code', async () => {
    const response = await updateEvent(
      eventId,
      updateBody({ code: 'SEED-EVENT-01' }),
      await adminToken(),
    );

    expect(response.status).toBe(200);
    expect(response.body.code).toBe('SEED-EVENT-01');
  });

  it('returns 404 NOT_FOUND for a well-formed id that does not exist', async () => {
    const response = await updateEvent(
      '00000000-0000-4000-8000-000000000000',
      updateBody(),
      await adminToken(),
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: expect.any(String), details: [] },
    });
  });

  it('returns 400 VALIDATION_ERROR for a malformed id', async () => {
    const response = await updateEvent('not-a-uuid', updateBody(), await adminToken());

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: 'id', message: expect.any(String) }],
    });
  });

  describe('authorization', () => {
    itRejectsNonAdmins((token) => updateEvent(eventId, updateBody(), token));
  });
});
