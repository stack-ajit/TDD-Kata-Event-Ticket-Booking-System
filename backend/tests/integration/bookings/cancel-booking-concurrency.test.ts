import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { USER_ID, insertTokenUsers, userToken } from '../../helpers/auth.js';
import { bookEvent, cancelBooking, seatsOf } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertBooking, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const app = createTestApp({ clock: () => NOW });

const count = (responses: { status: number }[], status: number) =>
  responses.filter((response) => response.status === status).length;

/** Seats left plus tickets still held by confirmed bookings: must never change. */
async function capacity(eventId: string): Promise<number> {
  const { rows } = await testPool.query<{ held: number }>(
    `SELECT COALESCE(SUM(tickets), 0)::int AS held
     FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId],
  );
  return (await seatsOf(eventId)) + rows[0]!.held;
}

describe('POST /api/bookings/:id/cancel under concurrency (BR-09, BR-10)', () => {
  beforeEach(async () => {
    await resetDatabase();
    await insertTokenUsers();
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('returns the seats once when the same booking is cancelled 5 times at once', async () => {
    const eventId = await insertEvent({ seats_available: 5 });
    const bookingId = await insertBooking(eventId, { userId: USER_ID, tickets: 2 });
    const token = await userToken();

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => cancelBooking(app, bookingId, token)),
    );

    expect(count(responses, 200)).toBe(1);
    expect(count(responses, 409)).toBe(4);
    for (const response of responses.filter((r) => r.status === 409)) {
      expect(response.body.error.code).toBe('ALREADY_CANCELLED');
    }
    expect(await seatsOf(eventId)).toBe(7);
  });

  it('returns every booking’s seats when 6 different bookings are cancelled at once', async () => {
    const eventId = await insertEvent({ seats_available: 0 });
    const bookingIds = await Promise.all(
      [1, 2, 3, 1, 2, 3].map((tickets) => insertBooking(eventId, { userId: USER_ID, tickets })),
    );
    const token = await userToken();

    const responses = await Promise.all(bookingIds.map((id) => cancelBooking(app, id, token)));

    expect(count(responses, 200)).toBe(6);
    expect(await seatsOf(eventId)).toBe(12);
  });

  it('keeps seats and bookings consistent when cancels and bookings race on one event', async () => {
    const eventId = await insertEvent({ seats_available: 0 });
    const cancels = await Promise.all(
      [2, 2, 2].map((tickets) => insertBooking(eventId, { userId: USER_ID, tickets })),
    );
    const token = await userToken();

    const responses = await Promise.all([
      ...cancels.map((id) => cancelBooking(app, id, token)),
      ...Array.from({ length: 8 }, () => bookEvent(app, eventId, token, { tickets: 1 })),
    ]);

    expect(responses.every((r) => r.status === 200 || r.status === 201 || r.status === 409)).toBe(
      true,
    );
    expect(count(responses.slice(0, 3), 200)).toBe(3);
    expect(await capacity(eventId)).toBe(6);
    expect(await seatsOf(eventId)).toBeGreaterThanOrEqual(0);
  });
});
