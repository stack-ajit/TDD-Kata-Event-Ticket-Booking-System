import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { insertTokenUsers, userToken } from '../../helpers/auth.js';
import { bookEvent, bookingRows, seatsOf } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

/** "Now" for these tests. Events are placed around it, to the millisecond. */
const NOW = new Date('2099-01-01T12:00:00.000Z');
const at = (msFromNow: number) => new Date(NOW.getTime() + msFromNow).toISOString();
const app = createTestApp({ clock: () => NOW });

function expectConflict(response: { status: number; body: unknown }, code: string) {
  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: { code, message: expect.any(String), details: [] } });
}

describe('POST /api/events/:id/book business rules (BR-03, BR-04, BR-05)', () => {
  beforeEach(async () => {
    await resetDatabase();
    await insertTokenUsers();
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  describe('an event that has started (BR-05)', () => {
    it.each([
      ['started a day ago', -86_400_000],
      ['starts exactly now', 0],
    ])('returns 409 EVENT_STARTED when it %s, and books nothing', async (_label, offset) => {
      const eventId = await insertEvent({ starts_at: at(offset), seats_available: 10 });

      expectConflict(
        await bookEvent(app, eventId, await userToken(), { tickets: 1 }),
        'EVENT_STARTED',
      );
      expect(await seatsOf(eventId)).toBe(10);
      expect(await bookingRows()).toEqual([]);
    });

    it('still books an event that starts one millisecond from now', async () => {
      const eventId = await insertEvent({ starts_at: at(1), seats_available: 10 });

      const response = await bookEvent(app, eventId, await userToken(), { tickets: 1 });

      expect(response.status).toBe(201);
      expect(await seatsOf(eventId)).toBe(9);
    });

    it('reports EVENT_STARTED before INSUFFICIENT_SEATS when both apply', async () => {
      const eventId = await insertEvent({ starts_at: at(-1), seats_available: 0 });

      expectConflict(
        await bookEvent(app, eventId, await userToken(), { tickets: 1 }),
        'EVENT_STARTED',
      );
    });
  });

  describe('not enough seats (BR-03)', () => {
    it('returns 409 INSUFFICIENT_SEATS with the seats left, and books nothing', async () => {
      const eventId = await insertEvent({ seats_available: 3 });

      const response = await bookEvent(app, eventId, await userToken(), { tickets: 4 });

      expectConflict(response, 'INSUFFICIENT_SEATS');
      expect(response.body.error.message).toBe('Only 3 seats are available.');
      expect(await seatsOf(eventId)).toBe(3);
      expect(await bookingRows()).toEqual([]);
    });

    it('uses the singular for one seat left', async () => {
      const eventId = await insertEvent({ seats_available: 1 });

      const response = await bookEvent(app, eventId, await userToken(), { tickets: 2 });

      expect(response.body.error.message).toBe('Only 1 seat is available.');
    });

    it('returns 409 INSUFFICIENT_SEATS for a sold-out event', async () => {
      const eventId = await insertEvent({ seats_available: 0 });

      const response = await bookEvent(app, eventId, await userToken(), { tickets: 1 });

      expectConflict(response, 'INSUFFICIENT_SEATS');
      expect(response.body.error.message).toBe('This event is sold out.');
      expect(await seatsOf(eventId)).toBe(0);
      expect(await bookingRows()).toEqual([]);
    });

    it('rejects a second booking that would oversell, after a first one succeeds', async () => {
      const eventId = await insertEvent({ seats_available: 5 });
      const token = await userToken();

      expect((await bookEvent(app, eventId, token, { tickets: 3 })).status).toBe(201);
      expectConflict(await bookEvent(app, eventId, token, { tickets: 3 }), 'INSUFFICIENT_SEATS');

      expect(await seatsOf(eventId)).toBe(2);
      expect(await bookingRows()).toHaveLength(1);
    });
  });
});
