import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, sqlErrorCode, testPool } from '../../helpers/db.js';

const CHECK_VIOLATION = '23514';
const FOREIGN_KEY_VIOLATION = '23503';
const INVALID_ENUM_VALUE = '22P02';

interface BookingRow {
  user_id: string;
  event_id: string;
  tickets: number;
  unit_price_cents: number;
  total_price_cents: number | string;
  status?: string;
  cancelled_at?: string | null;
}

let userId: string;
let eventId: string;

function insertBookingSql(overrides: Partial<BookingRow> = {}): [string, unknown[]] {
  const booking: BookingRow = {
    user_id: userId,
    event_id: eventId,
    tickets: 2,
    unit_price_cents: 150000,
    total_price_cents: 300000,
    status: 'confirmed',
    cancelled_at: null,
    ...overrides,
  };
  return [
    `INSERT INTO bookings
       (user_id, event_id, tickets, unit_price_cents, total_price_cents, status, cancelled_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      booking.user_id,
      booking.event_id,
      booking.tickets,
      booking.unit_price_cents,
      booking.total_price_cents,
      booking.status,
      booking.cancelled_at,
    ],
  ];
}

describe('bookings table constraints', () => {
  beforeEach(async () => {
    await resetDatabase();
    const user = await testPool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ('Asha', 'asha@example.com', 'h') RETURNING id`,
    );
    const event = await testPool.query(
      `INSERT INTO events (code, name, venue, category, starts_at, price_cents, seats_available)
       VALUES ('ROCK-01', 'Rock Night', 'Dome', 'concert', '2027-01-20T14:30:00Z', 150000, 100000)
       RETURNING id`,
    );
    userId = user.rows[0].id;
    eventId = event.rows[0].id;
  });
  afterAll(() => testPool.end());

  it('stores a booking as confirmed, with a booking time and no cancellation time (BR-06)', async () => {
    const { rows } = await testPool.query(...insertBookingSql());

    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rows[0].status).toBe('confirmed');
    expect(rows[0].booked_at).toBeInstanceOf(Date);
    expect(rows[0].cancelled_at).toBeNull();
  });

  it.each([
    ['0 tickets', { tickets: 0, total_price_cents: 0 }],
    ['negative tickets', { tickets: -1, total_price_cents: -150000 }],
    ['more than 100,000 tickets', { tickets: 100_001, total_price_cents: 15_000_150_000 }],
    ['a negative unit price', { unit_price_cents: -1, total_price_cents: -2 }],
    ['a total that is not unit price x tickets', { total_price_cents: 299999 }],
  ])('rejects %s', async (_label, overrides) => {
    expect(await sqlErrorCode(...insertBookingSql(overrides))).toBe(CHECK_VIOLATION);
  });

  it('stores the largest possible total without integer overflow', async () => {
    // 10,000,000 cents x 100,000 tickets = 10^12, far above INTEGER's 2,147,483,647.
    const { rows } = await testPool.query(
      ...insertBookingSql({
        tickets: 100_000,
        unit_price_cents: 10_000_000,
        total_price_cents: '1000000000000',
      }),
    );

    expect(rows[0].total_price_cents).toBe('1000000000000');
  });

  it('requires cancelled_at exactly when the status is cancelled', async () => {
    expect(await sqlErrorCode(...insertBookingSql({ status: 'cancelled' }))).toBe(CHECK_VIOLATION);
    expect(await sqlErrorCode(...insertBookingSql({ cancelled_at: '2026-12-12T10:00:00Z' }))).toBe(
      CHECK_VIOLATION,
    );

    const { rows } = await testPool.query(
      ...insertBookingSql({ status: 'cancelled', cancelled_at: '2026-12-12T10:00:00Z' }),
    );
    expect(rows[0].status).toBe('cancelled');
  });

  it('rejects a status outside confirmed and cancelled', async () => {
    expect(await sqlErrorCode(...insertBookingSql({ status: 'pending' }))).toBe(INVALID_ENUM_VALUE);
  });

  it('rejects a booking for a user or event that does not exist', async () => {
    const missing = '00000000-0000-0000-0000-000000000000';

    expect(await sqlErrorCode(...insertBookingSql({ user_id: missing }))).toBe(
      FOREIGN_KEY_VIOLATION,
    );
    expect(await sqlErrorCode(...insertBookingSql({ event_id: missing }))).toBe(
      FOREIGN_KEY_VIOLATION,
    );
  });

  it('blocks deleting an event that has bookings, even cancelled ones', async () => {
    await testPool.query(
      ...insertBookingSql({ status: 'cancelled', cancelled_at: '2026-12-12T10:00:00Z' }),
    );

    expect(await sqlErrorCode('DELETE FROM events WHERE id = $1', [eventId])).toBe(
      FOREIGN_KEY_VIOLATION,
    );
  });

  it('blocks deleting a user who has bookings', async () => {
    await testPool.query(...insertBookingSql());

    expect(await sqlErrorCode('DELETE FROM users WHERE id = $1', [userId])).toBe(
      FOREIGN_KEY_VIOLATION,
    );
  });
});
