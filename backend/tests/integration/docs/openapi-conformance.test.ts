import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import request, { type Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { adminToken, insertTokenUsers, userToken } from '../../helpers/auth.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { eventBody } from '../../helpers/events.js';
import {
  loadDereferencedSpec,
  operation,
  type OpenApiDocument,
  type Operation,
} from '../../helpers/openapi.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');
const app = createTestApp({ clock: () => NOW });

let spec: OpenApiDocument;
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats.default(ajv);

/**
 * Asserts that the status is one the operation documents and that the body
 * matches the schema documented for that status. Schemas forbid extra
 * properties, so an undocumented field fails as surely as a missing one.
 */
function expectDocumented(key: string, response: Response) {
  const responses = operation(spec, key).responses as Record<string, Operation>;
  const documented = responses[String(response.status)];
  expect(documented, `${key} returned undocumented status ${response.status}`).toBeDefined();
  if (response.status === 204) {
    expect(response.text).toBe('');
    return;
  }
  const schema = documented?.content['application/json'].schema;
  const valid = ajv.validate(schema, response.body);
  expect(ajv.errors ?? [], `${key} ${response.status}: ${JSON.stringify(response.body)}`).toEqual(
    [],
  );
  expect(valid).toBe(true);
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('real responses match openapi.yaml', () => {
  let user: string;
  let admin: string;

  beforeAll(async () => {
    spec = await loadDereferencedSpec();
    await resetDatabase();
    await insertTokenUsers();
    user = await userToken();
    admin = await adminToken();
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('health', async () => {
    expectDocumented('GET /api/health', await request(app).get('/api/health'));
  });

  it('register and login, with their errors', async () => {
    const account = { name: 'Asha', email: 'asha@example.com', password: 'correct-horse-1' };
    expectDocumented(
      'POST /api/auth/register',
      await request(app).post('/api/auth/register').send(account),
    );
    expectDocumented(
      'POST /api/auth/register',
      await request(app).post('/api/auth/register').send(account),
    );
    expectDocumented(
      'POST /api/auth/register',
      await request(app).post('/api/auth/register').send({}),
    );
    expectDocumented(
      'POST /api/auth/login',
      await request(app)
        .post('/api/auth/login')
        .send({ email: account.email, password: account.password }),
    );
    expectDocumented(
      'POST /api/auth/login',
      await request(app)
        .post('/api/auth/login')
        .send({ email: account.email, password: 'wrong-password' }),
    );
    expectDocumented(
      'POST /api/auth/login',
      await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify({ email: 'a@example.com', password: 'x'.repeat(11 * 1024) })),
    );
  });

  it('the whole event and booking lifecycle, with its errors', async () => {
    const created = await request(app)
      .post('/api/events')
      .set(auth(admin))
      .send(eventBody({ seatsAvailable: 3 }));
    expectDocumented('POST /api/events', created);
    const eventId = created.body.id as string;
    const eventPath = `/api/events/${eventId}`;

    expectDocumented(
      'POST /api/events',
      await request(app)
        .post('/api/events')
        .set(auth(admin))
        .send(eventBody({ seatsAvailable: 3 })),
    );
    expectDocumented(
      'POST /api/events',
      await request(app).post('/api/events').set(auth(user)).send(eventBody()),
    );
    expectDocumented('POST /api/events', await request(app).post('/api/events').send(eventBody()));

    expectDocumented('GET /api/events', await request(app).get('/api/events').set(auth(user)));
    expectDocumented(
      'GET /api/events/search',
      await request(app).get('/api/events/search?q=rock&minPrice=0').set(auth(user)),
    );
    expectDocumented(
      'GET /api/events/search',
      await request(app).get('/api/events/search?page=2').set(auth(user)),
    );

    const changes: Record<string, unknown> = eventBody({ name: 'Rock Night Live' });
    delete changes.seatsAvailable; // PUT refuses seats (Q4)
    expectDocumented(
      'PUT /api/events/{id}',
      await request(app).put(eventPath).set(auth(admin)).send(changes),
    );
    expectDocumented(
      'PUT /api/events/{id}',
      await request(app)
        .put('/api/events/00000000-0000-4000-8000-000000000000')
        .set(auth(admin))
        .send(changes),
    );
    expectDocumented(
      'PUT /api/events/{id}',
      await request(app).put('/api/events/not-a-uuid').set(auth(admin)).send(changes),
    );

    expectDocumented(
      'POST /api/events/{id}/add-seats',
      await request(app).post(`${eventPath}/add-seats`).set(auth(admin)).send({ seats: 2 }),
    );
    expectDocumented(
      'POST /api/events/{id}/add-seats',
      await request(app).post(`${eventPath}/add-seats`).set(auth(admin)).send({ seats: 100_000 }),
    );

    const booked = await request(app)
      .post(`${eventPath}/book`)
      .set(auth(user))
      .send({ tickets: 2 });
    expectDocumented('POST /api/events/{id}/book', booked);
    expectDocumented(
      'POST /api/events/{id}/book',
      await request(app).post(`${eventPath}/book`).set(auth(user)).send({ tickets: 50 }),
    );
    expectDocumented(
      'POST /api/events/{id}/book',
      await request(app).post(`${eventPath}/book`).set(auth(user)).send({ tickets: '2' }),
    );

    expectDocumented(
      'GET /api/bookings/me',
      await request(app).get('/api/bookings/me').set(auth(user)),
    );

    const cancelPath = `/api/bookings/${booked.body.id as string}/cancel`;
    expectDocumented(
      'POST /api/bookings/{id}/cancel',
      await request(app).post(cancelPath).set(auth(admin)),
    );
    expectDocumented(
      'POST /api/bookings/{id}/cancel',
      await request(app).post(cancelPath).set(auth(user)),
    );
    expectDocumented(
      'POST /api/bookings/{id}/cancel',
      await request(app).post(cancelPath).set(auth(user)),
    );
    expectDocumented(
      'GET /api/bookings/me',
      await request(app).get('/api/bookings/me').set(auth(user)),
    );

    expectDocumented(
      'DELETE /api/events/{id}',
      await request(app).delete(eventPath).set(auth(admin)),
    );
    const spare = await request(app)
      .post('/api/events')
      .set(auth(admin))
      .send(eventBody({ code: 'SPARE-2099' }));
    expectDocumented(
      'DELETE /api/events/{id}',
      await request(app)
        .delete(`/api/events/${spare.body.id as string}`)
        .set(auth(admin)),
    );
    expectDocumented(
      'DELETE /api/events/{id}',
      await request(app)
        .delete(`/api/events/${spare.body.id as string}`)
        .set(auth(admin)),
    );
  });

  it('booking and adding seats on an event that has started', async () => {
    const { rows } = await testPool.query<{ id: string }>(
      `INSERT INTO events (code, name, venue, category, starts_at, price_cents, seats_available)
       VALUES ('PAST-2098', 'Old Show', 'Hall', 'other', '2098-12-31T20:00:00Z', 100, 5) RETURNING id`,
    );
    const pastPath = `/api/events/${rows[0]!.id}`;
    expectDocumented(
      'POST /api/events/{id}/book',
      await request(app).post(`${pastPath}/book`).set(auth(user)).send({ tickets: 1 }),
    );
    expectDocumented(
      'POST /api/events/{id}/add-seats',
      await request(app).post(`${pastPath}/add-seats`).set(auth(admin)).send({ seats: 1 }),
    );
  });
});
