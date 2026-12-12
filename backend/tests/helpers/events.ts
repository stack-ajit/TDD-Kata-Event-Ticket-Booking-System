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

/**
 * Inserts a user and a booking for the event, straight into the database.
 * For tests that need a booking in a given state (for example cancelled)
 * without going through POST /api/events/:id/book.
 */
export async function insertBooking(
  eventId: string,
  {
    status = 'confirmed',
    tickets = 2,
    unitPriceCents = 50_000,
    userId,
    bookedAt = new Date().toISOString(),
  }: {
    status?: string;
    tickets?: number;
    unitPriceCents?: number;
    /** An existing user; when left out, a new user is created for the booking. */
    userId?: string;
    bookedAt?: string;
  } = {},
): Promise<string> {
  const ownerId =
    userId ??
    (
      await testPool.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash)
         VALUES ('Booker', 'booker-' || gen_random_uuid() || '@example.com', 'hash') RETURNING id`,
      )
    ).rows[0]!.id;
  const { rows } = await testPool.query<{ id: string }>(
    `INSERT INTO bookings
       (user_id, event_id, tickets, unit_price_cents, total_price_cents, status, booked_at,
        cancelled_at)
     VALUES ($1, $2, $3, $4, $5, $6::booking_status, $7,
             CASE WHEN $6::text = 'cancelled' THEN $7::timestamptz END) RETURNING id`,
    [ownerId, eventId, tickets, unitPriceCents, unitPriceCents * tickets, status, bookedAt],
  );
  return rows[0]!.id;
}
