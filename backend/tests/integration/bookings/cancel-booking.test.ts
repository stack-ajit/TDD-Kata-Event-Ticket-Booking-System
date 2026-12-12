import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { ADMIN_ID, USER_ID, adminToken, insertTokenUsers, userToken } from '../../helpers/auth.js';
import { bookingState, cancelBooking, seatsOf } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { FUTURE, insertBooking, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const at = (msFromNow: number) => new Date(NOW.getTime() + msFromNow).toISOString();
const app = createTestApp({ clock: () => NOW });

function expectError(response: { status: number; body: unknown }, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.body).toEqual({ error: { code, message: expect.any(String), details: [] } });
}

describe('POST /api/bookings/:id/cancel (API-11, BR-07 to BR-10)', () => {
  let eventId: string;

  beforeEach(async () => {
    await resetDatabase();
    await insertTokenUsers();
    eventId = await insertEvent({ code: 'ROCK-2099', name: 'Rock Night', seats_available: 5 });
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('cancels the caller’s booking: 200, status cancelled, and the seats come back (BR-09)', async () => {
    const bookingId = await insertBooking(eventId, {
      userId: USER_ID,
      tickets: 3,
      unitPriceCents: 1_000,
      bookedAt: '2098-12-01T10:00:00.000Z',
    });

    const response = await cancelBooking(app, bookingId, await userToken());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: bookingId,
      event: { id: eventId, code: 'ROCK-2099', name: 'Rock Night', startsAt: FUTURE },
      tickets: 3,
      unitPriceCents: 1_000,
      totalPriceCents: 3_000,
      status: 'cancelled',
      bookedAt: '2098-12-01T10:00:00.000Z',
      cancelledAt: NOW.toISOString(),
      canCancel: false,
    });
    expect(await seatsOf(eventId)).toBe(8);
    expect(await bookingState(bookingId)).toEqual({ status: 'cancelled', cancelled_at: NOW });
  });

  it('lets an admin cancel their own booking', async () => {
    const bookingId = await insertBooking(eventId, { userId: ADMIN_ID, tickets: 1 });

    const response = await cancelBooking(app, bookingId, await adminToken());

    expect(response.status).toBe(200);
    expect(await seatsOf(eventId)).toBe(6);
  });

  it('still cancels when the event starts one millisecond from now', async () => {
    const soon = await insertEvent({ code: 'SOON-2099', starts_at: at(1), seats_available: 0 });
    const bookingId = await insertBooking(soon, { userId: USER_ID, tickets: 2 });

    const response = await cancelBooking(app, bookingId, await userToken());

    expect(response.status).toBe(200);
    expect(await seatsOf(soon)).toBe(2);
  });

  describe('refusals change nothing', () => {
    async function expectUnchanged(bookingId: string, seats = 5, status = 'confirmed') {
      expect(await seatsOf(eventId)).toBe(seats);
      expect((await bookingState(bookingId)).status).toBe(status);
    }

    it('returns 404 NOT_FOUND for a well-formed id that does not exist', async () => {
      const response = await cancelBooking(
        app,
        '00000000-0000-4000-8000-000000000000',
        await userToken(),
      );

      expectError(response, 404, 'NOT_FOUND');
      expect(response.body.error.message).toBe('Booking not found.');
    });

    it('returns 400 VALIDATION_ERROR for a malformed id', async () => {
      const response = await cancelBooking(app, 'not-a-uuid', await userToken());

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details[0].field).toBe('id');
    });

    it('returns 403 FORBIDDEN for another user’s booking (BR-07)', async () => {
      const bookingId = await insertBooking(eventId, { tickets: 2 });

      expectError(await cancelBooking(app, bookingId, await userToken()), 403, 'FORBIDDEN');
      await expectUnchanged(bookingId);
    });

    it('returns 403 to an admin for someone else’s booking: only the booker may cancel', async () => {
      const bookingId = await insertBooking(eventId, { userId: USER_ID, tickets: 2 });

      expectError(await cancelBooking(app, bookingId, await adminToken()), 403, 'FORBIDDEN');
      await expectUnchanged(bookingId);
    });

    it('checks ownership before status: another user’s cancelled booking is still 403', async () => {
      const bookingId = await insertBooking(eventId, { status: 'cancelled' });

      expectError(await cancelBooking(app, bookingId, await userToken()), 403, 'FORBIDDEN');
    });

    it('returns 409 ALREADY_CANCELLED and does not return the seats twice (BR-10)', async () => {
      const bookingId = await insertBooking(eventId, {
        userId: USER_ID,
        status: 'cancelled',
        tickets: 2,
      });
      const before = await bookingState(bookingId);

      expectError(await cancelBooking(app, bookingId, await userToken()), 409, 'ALREADY_CANCELLED');
      expect(await seatsOf(eventId)).toBe(5);
      expect(await bookingState(bookingId)).toEqual(before);
    });

    it('refuses a second cancel after a first one succeeds', async () => {
      const bookingId = await insertBooking(eventId, { userId: USER_ID, tickets: 2 });
      const token = await userToken();

      expect((await cancelBooking(app, bookingId, token)).status).toBe(200);
      expectError(await cancelBooking(app, bookingId, token), 409, 'ALREADY_CANCELLED');
      expect(await seatsOf(eventId)).toBe(7);
    });

    it.each([
      ['started a day ago', -86_400_000],
      ['starts exactly now', 0],
    ])('returns 409 EVENT_STARTED when the event %s (BR-08)', async (_label, offset) => {
      const started = await insertEvent({ code: 'LIVE-2099', starts_at: at(offset) });
      const bookingId = await insertBooking(started, { userId: USER_ID, tickets: 2 });

      expectError(await cancelBooking(app, bookingId, await userToken()), 409, 'EVENT_STARTED');
      expect(await seatsOf(started)).toBe(10);
      expect((await bookingState(bookingId)).status).toBe('confirmed');
    });

    it('reports ALREADY_CANCELLED before EVENT_STARTED when both apply', async () => {
      const started = await insertEvent({ code: 'LIVE-2099', starts_at: at(-1) });
      const bookingId = await insertBooking(started, { userId: USER_ID, status: 'cancelled' });

      expectError(await cancelBooking(app, bookingId, await userToken()), 409, 'ALREADY_CANCELLED');
    });

    it.each([
      ['no token', undefined],
      ['a malformed token', 'not-a-jwt'],
    ])('returns 401 UNAUTHENTICATED with %s', async (_label, token) => {
      const bookingId = await insertBooking(eventId, { userId: USER_ID });

      expectError(await cancelBooking(app, bookingId, token), 401, 'UNAUTHENTICATED');
      await expectUnchanged(bookingId);
    });
  });
});
