import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken, itRejectsNonAdmins } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { eventBody, FUTURE } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp();

function createEvent(body: Record<string, unknown>, token?: string) {
  const req = request(app).post('/api/events');
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req.send(body);
}

describe('POST /api/events (API-03, EVT-01)', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('lets an admin create an event: 201 with the stored event', async () => {
    const response = await createEvent(eventBody(), await adminToken());

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      code: 'ROCK-2099-01',
      name: 'Rock Night',
      venue: 'NSCI Dome',
      category: 'concert',
      startsAt: FUTURE,
      priceCents: 150_000,
      seatsAvailable: 120,
      isSoldOut: false,
      hasStarted: false,
    });

    const { rows } = await testPool.query('SELECT * FROM events WHERE id = $1', [response.body.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      code: 'ROCK-2099-01',
      price_cents: 150_000,
      seats_available: 120,
    });
    expect(rows[0].starts_at.toISOString()).toBe(FUTURE);
  });

  it('uppercases the code and trims the name and venue', async () => {
    const response = await createEvent(
      eventBody({ code: 'rock-2099-02', name: '  Rock Night  ', venue: ' NSCI Dome ' }),
      await adminToken(),
    );

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      code: 'ROCK-2099-02',
      name: 'Rock Night',
      venue: 'NSCI Dome',
    });
  });

  it('accepts zero seats and a free event, and reports it as sold out', async () => {
    const response = await createEvent(
      eventBody({ seatsAvailable: 0, priceCents: 0 }),
      await adminToken(),
    );

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ seatsAvailable: 0, priceCents: 0, isSoldOut: true });
  });

  describe('authorization', () => {
    itRejectsNonAdmins((token) => createEvent(eventBody(), token));
  });
});
