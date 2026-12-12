import { testPool } from './db.js';

/** A start time comfortably in the future, so tests never age into the past. */
export const FUTURE = '2099-06-15T18:30:00.000Z';

/** A valid POST /api/events body. */
export function eventBody(overrides: Record<string, unknown> = {}) {
  return {
    code: 'ROCK-2099-01',
    name: 'Rock Night',
    venue: 'NSCI Dome',
    category: 'concert',
    startsAt: FUTURE,
    priceCents: 150_000,
    seatsAvailable: 120,
    ...overrides,
  };
}

/** Inserts an event directly with SQL and returns its id. */
export async function insertEvent(overrides: Partial<Record<string, unknown>> = {}) {
  const event = {
    code: 'SEED-EVENT-01',
    name: 'Seeded Event',
    venue: 'Hall 1',
    category: 'conference',
    starts_at: FUTURE,
    price_cents: 50_000,
    seats_available: 10,
    ...overrides,
  };
  const { rows } = await testPool.query<{ id: string }>(
    `INSERT INTO events (code, name, venue, category, starts_at, price_cents, seats_available)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [
      event.code,
      event.name,
      event.venue,
      event.category,
      event.starts_at,
      event.price_cents,
      event.seats_available,
    ],
  );
  return rows[0]!.id;
}
