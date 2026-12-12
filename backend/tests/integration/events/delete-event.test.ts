import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken, itRejectsNonAdmins } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertBooking, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp();

function deleteEvent(id: string, token?: string) {
  const req = request(app).delete(`/api/events/${id}`);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req;
}

async function eventExists(id: string): Promise<boolean> {
  const { rowCount } = await testPool.query('SELECT 1 FROM events WHERE id = $1', [id]);
  return rowCount === 1;
}

function expectHasBookings(response: request.Response) {
  expect(response.status).toBe(409);
  expect(response.body).toEqual({
    error: { code: 'EVENT_HAS_BOOKINGS', message: expect.any(String), details: [] },
  });
}

describe('DELETE /api/events/:id (API-07, Q3)', () => {
  let eventId: string;

  beforeEach(async () => {
    await resetDatabase();
    eventId = await insertEvent();
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('lets an admin delete an event with no bookings: 204 and no body', async () => {
    const response = await deleteEvent(eventId, await adminToken());

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(await eventExists(eventId)).toBe(false);
  });

  it('returns 404 NOT_FOUND for a well-formed id that does not exist', async () => {
    const response = await deleteEvent('00000000-0000-4000-8000-000000000000', await adminToken());

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(await eventExists(eventId)).toBe(true);
  });

  it('returns 400 VALIDATION_ERROR for a malformed id', async () => {
    const response = await deleteEvent('123', await adminToken());

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: 'id', message: expect.any(String) }],
    });
  });

  it('returns 409 EVENT_HAS_BOOKINGS when a confirmed booking exists, and keeps both', async () => {
    const bookingId = await insertBooking(eventId);

    expectHasBookings(await deleteEvent(eventId, await adminToken()));

    expect(await eventExists(eventId)).toBe(true);
    const { rowCount } = await testPool.query('SELECT 1 FROM bookings WHERE id = $1', [bookingId]);
    expect(rowCount).toBe(1);
  });

  it('returns 409 EVENT_HAS_BOOKINGS when the only booking is cancelled', async () => {
    await insertBooking(eventId, { status: 'cancelled' });

    expectHasBookings(await deleteEvent(eventId, await adminToken()));
    expect(await eventExists(eventId)).toBe(true);
  });

  it('returns 409, not 500, when a booking commits while the delete is in progress', async () => {
    const token = await adminToken();
    const booker = await testPool.connect();
    try {
      // A booking transaction that has inserted but not yet committed. Its
      // foreign key holds a lock on the event row, so the delete must wait.
      await booker.query('BEGIN');
      const user = await booker.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash)
         VALUES ('Racer', 'racer@example.com', 'hash') RETURNING id`,
      );
      await booker.query(
        `INSERT INTO bookings (user_id, event_id, tickets, unit_price_cents, total_price_cents)
         VALUES ($1, $2, 1, 50000, 50000)`,
        [user.rows[0]!.id, eventId],
      );

      const pending = deleteEvent(eventId, token).then((response) => response);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await booker.query('COMMIT');

      expectHasBookings(await pending);
    } finally {
      booker.release();
    }
    expect(await eventExists(eventId)).toBe(true);
  });

  describe('authorization', () => {
    itRejectsNonAdmins((token) => deleteEvent(eventId, token));
  });
});
