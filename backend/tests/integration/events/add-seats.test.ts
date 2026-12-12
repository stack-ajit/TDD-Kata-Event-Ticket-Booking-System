import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken, itRejectsNonAdmins } from '../../helpers/auth.js';
import { seatsOf } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { FUTURE, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const at = (msFromNow: number) => new Date(NOW.getTime() + msFromNow).toISOString();
const app = createTestApp({ clock: () => NOW });

function addSeats(id: string, body?: unknown, token?: string) {
  const req = request(app).post(`/api/events/${id}/add-seats`);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return body === undefined ? req : req.send(body as object);
}

function expectConflict(response: { status: number; body: unknown }, code: string) {
  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: { code, message: expect.any(String), details: [] } });
}

describe('POST /api/events/:id/add-seats (API-09)', () => {
  let eventId: string;

  beforeEach(async () => {
    await resetDatabase();
    eventId = await insertEvent({ code: 'ROCK-2099', seats_available: 10 });
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('lets an admin add seats: 200 with the updated event', async () => {
    const response = await addSeats(eventId, { seats: 5 }, await adminToken());

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: eventId,
      code: 'ROCK-2099',
      startsAt: FUTURE,
      seatsAvailable: 15,
      isSoldOut: false,
      hasStarted: false,
    });
    expect(await seatsOf(eventId)).toBe(15);
  });

  it('makes a sold-out event bookable again', async () => {
    const soldOut = await insertEvent({ code: 'SOLD-2099', seats_available: 0 });

    const response = await addSeats(soldOut, { seats: 3 }, await adminToken());

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ seatsAvailable: 3, isSoldOut: false });
  });

  describe('the 100,000 seat limit (approved decision 1)', () => {
    it('allows reaching the limit exactly', async () => {
      const big = await insertEvent({ code: 'BIG-2099', seats_available: 99_990 });

      const response = await addSeats(big, { seats: 10 }, await adminToken());

      expect(response.status).toBe(200);
      expect(await seatsOf(big)).toBe(100_000);
    });

    it('returns 409 SEAT_LIMIT_EXCEEDED with the room left, and changes nothing', async () => {
      const big = await insertEvent({ code: 'BIG-2099', seats_available: 99_990 });

      const response = await addSeats(big, { seats: 11 }, await adminToken());

      expectConflict(response, 'SEAT_LIMIT_EXCEEDED');
      expect(response.body.error.message).toBe(
        'Only 10 more seats can be added; the limit is 100,000.',
      );
      expect(await seatsOf(big)).toBe(99_990);
    });

    it('uses the singular for one seat of room', async () => {
      const big = await insertEvent({ code: 'BIG-2099', seats_available: 99_999 });

      const response = await addSeats(big, { seats: 2 }, await adminToken());

      expect(response.body.error.message).toBe(
        'Only 1 more seat can be added; the limit is 100,000.',
      );
    });

    it('says so when the event is already at the limit', async () => {
      const full = await insertEvent({ code: 'FULL-2099', seats_available: 100_000 });

      const response = await addSeats(full, { seats: 1 }, await adminToken());

      expectConflict(response, 'SEAT_LIMIT_EXCEEDED');
      expect(response.body.error.message).toBe(
        'This event already has the maximum of 100,000 seats.',
      );
    });

    it('never exceeds the limit when two admins add seats at the same time', async () => {
      const empty = await insertEvent({ code: 'NEW-2099', seats_available: 0 });
      const token = await adminToken();

      const responses = await Promise.all([
        addSeats(empty, { seats: 60_000 }, token),
        addSeats(empty, { seats: 60_000 }, token),
      ]);

      expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await seatsOf(empty)).toBe(60_000);
    });
  });

  describe('an event that has started (approved decision 2)', () => {
    it.each([
      ['started a day ago', -86_400_000],
      ['starts exactly now', 0],
    ])('returns 409 EVENT_STARTED when it %s, and changes nothing', async (_label, offset) => {
      const live = await insertEvent({
        code: 'LIVE-2099',
        starts_at: at(offset),
        seats_available: 4,
      });

      expectConflict(await addSeats(live, { seats: 1 }, await adminToken()), 'EVENT_STARTED');
      expect(await seatsOf(live)).toBe(4);
    });

    it('still adds seats to an event starting one millisecond from now', async () => {
      const soon = await insertEvent({ code: 'SOON-2099', starts_at: at(1), seats_available: 4 });

      expect((await addSeats(soon, { seats: 1 }, await adminToken())).status).toBe(200);
    });

    it('reports EVENT_STARTED before SEAT_LIMIT_EXCEEDED when both apply', async () => {
      const live = await insertEvent({
        code: 'LIVE-2099',
        starts_at: at(-1),
        seats_available: 100_000,
      });

      expectConflict(await addSeats(live, { seats: 1 }, await adminToken()), 'EVENT_STARTED');
    });
  });

  describe('validation', () => {
    it.each([
      ['a numeric string', { seats: '5' }],
      ['a decimal', { seats: 1.5 }],
      ['zero', { seats: 0 }],
      ['a negative number', { seats: -1 }],
      ['null', { seats: null }],
      ['a missing field', {}],
      ['more than 100,000', { seats: 100_001 }],
    ])('returns 400 on seats for %s, and changes nothing', async (_label, body) => {
      const response = await addSeats(eventId, body, await adminToken());

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details).toEqual([
        { field: 'seats', message: expect.any(String) },
      ]);
      expect(await seatsOf(eventId)).toBe(10);
    });

    it('returns 400 for an unknown field, naming it', async () => {
      const response = await addSeats(eventId, { seats: 1, priceCents: 1 }, await adminToken());

      expect(response.status).toBe(400);
      expect(response.body.error.details).toEqual([
        { field: 'priceCents', message: 'Unknown field.' },
      ]);
      expect(await seatsOf(eventId)).toBe(10);
    });

    it('returns 400 VALIDATION_ERROR for a malformed id', async () => {
      const response = await addSeats('123', { seats: 1 }, await adminToken());

      expect(response.status).toBe(400);
      expect(response.body.error.details[0].field).toBe('id');
    });

    it('returns 404 NOT_FOUND for a well-formed id that does not exist', async () => {
      const response = await addSeats(
        '00000000-0000-4000-8000-000000000000',
        { seats: 1 },
        await adminToken(),
      );

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: { code: 'NOT_FOUND', message: 'Event not found.', details: [] },
      });
    });
  });

  describe('authorization', () => {
    itRejectsNonAdmins((token) => addSeats(eventId, { seats: 1 }, token));
  });
});
