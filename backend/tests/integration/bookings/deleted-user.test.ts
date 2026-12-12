import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createJwtTokenService } from '../../../src/lib/tokens.js';
import { TEST_CONFIG, createTestApp } from '../../helpers/app.js';
import { bookEvent, bookingRows, seatsOf } from '../../helpers/bookings.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const app = createTestApp({ clock: () => NOW });
const tokens = createJwtTokenService(TEST_CONFIG.jwtSecret, TEST_CONFIG.jwtExpiresInSeconds);

describe('a valid token whose user no longer exists (approved decision 3)', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('returns 401 UNAUTHENTICATED when booking, not 500, and takes no seats', async () => {
    const eventId = await insertEvent({ seats_available: 5 });
    // Correctly signed and unexpired, but no users row has this id.
    const token = await tokens.sign({ id: 'c0ffee00-0000-4000-8000-00000000dead', role: 'user' });

    const response = await bookEvent(app, eventId, token, { tickets: 2 });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'UNAUTHENTICATED', message: expect.any(String), details: [] },
    });
    expect(await seatsOf(eventId)).toBe(5);
    expect(await bookingRows()).toEqual([]);
  });
});
