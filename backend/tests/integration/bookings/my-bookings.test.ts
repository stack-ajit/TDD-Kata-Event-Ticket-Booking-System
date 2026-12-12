import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { ADMIN_ID, USER_ID, adminToken, insertTokenUsers, userToken } from '../../helpers/auth.js';
import { myBookings } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { FUTURE, insertBooking, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const app = createTestApp({ clock: () => NOW });

describe('GET /api/bookings/me (API-10)', () => {
  let rockId: string;
  let pastId: string;

  beforeEach(async () => {
    await resetDatabase();
    await insertTokenUsers();
    rockId = await insertEvent({ code: 'ROCK-2099', name: 'Rock Night', price_cents: 1_000 });
    pastId = await insertEvent({
      code: 'PAST-2098',
      name: 'Old Show',
      starts_at: '2098-12-31T20:00:00.000Z',
      price_cents: 500,
    });
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('returns only the caller’s bookings, newest first, both statuses, with the event and canCancel', async () => {
    const older = await insertBooking(rockId, {
      userId: USER_ID,
      tickets: 1,
      unitPriceCents: 1_000,
      bookedAt: '2098-11-01T10:00:00.000Z',
    });
    const cancelled = await insertBooking(rockId, {
      userId: USER_ID,
      status: 'cancelled',
      tickets: 3,
      unitPriceCents: 1_000,
      bookedAt: '2098-11-02T10:00:00.000Z',
    });
    const started = await insertBooking(pastId, {
      userId: USER_ID,
      tickets: 2,
      unitPriceCents: 500,
      bookedAt: '2098-11-03T10:00:00.000Z',
    });
    await insertBooking(rockId, { userId: ADMIN_ID, bookedAt: '2098-11-04T10:00:00.000Z' });
    await insertBooking(rockId, { bookedAt: '2098-11-05T10:00:00.000Z' }); // another user

    const response = await myBookings(app, await userToken());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: [
        {
          id: started,
          event: {
            id: pastId,
            code: 'PAST-2098',
            name: 'Old Show',
            startsAt: '2098-12-31T20:00:00.000Z',
          },
          tickets: 2,
          unitPriceCents: 500,
          totalPriceCents: 1_000,
          status: 'confirmed',
          bookedAt: '2098-11-03T10:00:00.000Z',
          cancelledAt: null,
          canCancel: false,
        },
        {
          id: cancelled,
          event: { id: rockId, code: 'ROCK-2099', name: 'Rock Night', startsAt: FUTURE },
          tickets: 3,
          unitPriceCents: 1_000,
          totalPriceCents: 3_000,
          status: 'cancelled',
          bookedAt: '2098-11-02T10:00:00.000Z',
          cancelledAt: '2098-11-02T10:00:00.000Z',
          canCancel: false,
        },
        {
          id: older,
          event: { id: rockId, code: 'ROCK-2099', name: 'Rock Night', startsAt: FUTURE },
          tickets: 1,
          unitPriceCents: 1_000,
          totalPriceCents: 1_000,
          status: 'confirmed',
          bookedAt: '2098-11-01T10:00:00.000Z',
          cancelledAt: null,
          canCancel: true,
        },
      ],
    });
  });

  it('returns an empty list for a user with no bookings', async () => {
    await insertBooking(rockId); // someone else's

    const response = await myBookings(app, await userToken());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: [] });
  });

  it('gives an admin their own bookings only', async () => {
    const mine = await insertBooking(rockId, { userId: ADMIN_ID });
    await insertBooking(rockId, { userId: USER_ID });

    const response = await myBookings(app, await adminToken());

    expect(response.status).toBe(200);
    expect(response.body.data.map((b: { id: string }) => b.id)).toEqual([mine]);
  });

  it('ignores a userId query parameter: the user always comes from the token', async () => {
    await insertBooking(rockId, { userId: ADMIN_ID });
    const token = await userToken();

    const response = await myBookings(app, token).query({ userId: ADMIN_ID });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: [] });
  });

  it.each([
    ['no token', undefined],
    ['a malformed token', 'not-a-jwt'],
  ])('returns 401 UNAUTHENTICATED with %s', async (_label, token) => {
    const response = await myBookings(app, token);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
