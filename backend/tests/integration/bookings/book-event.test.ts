import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { ADMIN_ID, USER_ID, adminToken, insertTokenUsers, userToken } from '../../helpers/auth.js';
import { bookEvent, bookingRows, seatsOf } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { FUTURE, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

/** "Now" for these tests; the seeded events start months later (FUTURE). */
const NOW = new Date('2099-01-01T12:00:00.000Z');
const app = createTestApp({ clock: () => NOW });

describe('POST /api/events/:id/book (API-08, BR-03, BR-06)', () => {
  let eventId: string;

  beforeEach(async () => {
    await resetDatabase();
    await insertTokenUsers();
    eventId = await insertEvent({
      code: 'ROCK-2099',
      name: 'Rock Night',
      price_cents: 150_000,
      seats_available: 10,
    });
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('books tickets for a user: 201 with the booking, and seats drop by the tickets booked', async () => {
    const response = await bookEvent(app, eventId, await userToken(), { tickets: 2 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      event: { id: eventId, code: 'ROCK-2099', name: 'Rock Night', startsAt: FUTURE },
      tickets: 2,
      unitPriceCents: 150_000,
      totalPriceCents: 300_000,
      status: 'confirmed',
      bookedAt: NOW.toISOString(),
    });
    expect(await seatsOf(eventId)).toBe(8);
  });

  it('stores the booking with the user, the price at booking time and the total', async () => {
    const response = await bookEvent(app, eventId, await userToken(), { tickets: 3 });

    const rows = await bookingRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: response.body.id,
      user_id: USER_ID,
      event_id: eventId,
      tickets: 3,
      unit_price_cents: 150_000,
      total_price_cents: '450000',
      status: 'confirmed',
      booked_at: NOW,
      cancelled_at: null,
    });
  });

  it('keeps the booked price when the event price changes later (BR-06)', async () => {
    await bookEvent(app, eventId, await userToken(), { tickets: 2 });

    await testPool.query('UPDATE events SET price_cents = 999 WHERE id = $1', [eventId]);

    const [row] = await bookingRows();
    expect(row).toMatchObject({ unit_price_cents: 150_000, total_price_cents: '300000' });
  });

  it('lets an admin book too (approved decision)', async () => {
    const response = await bookEvent(app, eventId, await adminToken(), { tickets: 1 });

    expect(response.status).toBe(201);
    expect((await bookingRows())[0]!.user_id).toBe(ADMIN_ID);
    expect(await seatsOf(eventId)).toBe(9);
  });

  it('allows booking exactly the seats that are left, leaving the event sold out', async () => {
    const response = await bookEvent(app, eventId, await userToken(), { tickets: 10 });

    expect(response.status).toBe(201);
    expect(await seatsOf(eventId)).toBe(0);
  });

  it('computes totals above the INTEGER range exactly (BIGINT)', async () => {
    const bigEvent = await insertEvent({
      code: 'BIG-2099',
      price_cents: 10_000_000,
      seats_available: 100_000,
    });

    const response = await bookEvent(app, bigEvent, await userToken(), { tickets: 100_000 });

    expect(response.status).toBe(201);
    expect(response.body.totalPriceCents).toBe(1_000_000_000_000);
    expect((await bookingRows())[0]!.total_price_cents).toBe('1000000000000');
  });
});
