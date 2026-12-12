import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { insertTokenUsers, userToken } from '../../helpers/auth.js';
import { bookEvent, bookingRows, seatsOf } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const app = createTestApp({ clock: () => NOW });

/** Fires `count` booking requests at once and returns their status codes. */
async function bookInParallel(eventId: string, count: number, tickets: number) {
  const token = await userToken();
  const responses = await Promise.all(
    Array.from({ length: count }, () => bookEvent(app, eventId, token, { tickets })),
  );
  return responses;
}

const statuses = (responses: { status: number }[]) =>
  responses.map((response) => response.status).sort();

describe('POST /api/events/:id/book under concurrency (BR-03, the last-seat race)', () => {
  beforeEach(async () => {
    await resetDatabase();
    await insertTokenUsers();
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('sells exactly 3 of 3 seats to 10 simultaneous 1-ticket requests; the other 7 get 409', async () => {
    const eventId = await insertEvent({ seats_available: 3 });

    const responses = await bookInParallel(eventId, 10, 1);

    expect(statuses(responses)).toEqual([201, 201, 201, 409, 409, 409, 409, 409, 409, 409]);
    for (const response of responses.filter((r) => r.status === 409)) {
      expect(response.body.error.code).toBe('INSUFFICIENT_SEATS');
    }
    expect(await seatsOf(eventId)).toBe(0);
    const rows = await bookingRows();
    expect(rows).toHaveLength(3);
    expect(rows.reduce((sum, row) => sum + row.tickets, 0)).toBe(3);
  });

  it('never oversells with multi-ticket requests: 20 requests for 2 tickets against 7 seats', async () => {
    const eventId = await insertEvent({ seats_available: 7 });

    const responses = await bookInParallel(eventId, 20, 2);

    expect(responses.filter((r) => r.status === 201)).toHaveLength(3);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(17);
    expect(await seatsOf(eventId)).toBe(1);
    expect(await bookingRows()).toHaveLength(3);
  });
});
