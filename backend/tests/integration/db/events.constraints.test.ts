import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, sqlErrorCode, testPool } from '../../helpers/db.js';

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';
const INVALID_ENUM_VALUE = '22P02';
const VALUE_TOO_LONG = '22001';

interface EventRow {
  code: string;
  name: string;
  venue: string;
  category: string;
  starts_at: string;
  price_cents: number;
  seats_available: number;
}

const validEvent: EventRow = {
  code: 'ROCK-2027-01',
  name: 'Rock Night',
  venue: 'NSCI Dome',
  category: 'concert',
  starts_at: '2027-01-20T14:30:00Z',
  price_cents: 150000,
  seats_available: 120,
};

/** Inserts an event built from validEvent with the given overrides. */
function insertEventSql(overrides: Partial<EventRow> = {}): [string, unknown[]] {
  const event = { ...validEvent, ...overrides };
  return [
    `INSERT INTO events (code, name, venue, category, starts_at, price_cents, seats_available)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      event.code,
      event.name,
      event.venue,
      event.category,
      event.starts_at,
      event.price_cents,
      event.seats_available,
    ],
  ];
}

describe('events table constraints', () => {
  beforeEach(resetDatabase);
  afterAll(() => testPool.end());

  it('stores a valid event with generated id and timestamps', async () => {
    const { rows } = await testPool.query(...insertEventSql());

    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rows[0].created_at).toBeInstanceOf(Date);
    expect(rows[0].updated_at).toBeInstanceOf(Date);
  });

  it('rejects a second event with the same code (BR-01)', async () => {
    await testPool.query(...insertEventSql());

    expect(await sqlErrorCode(...insertEventSql({ name: 'Another show' }))).toBe(UNIQUE_VIOLATION);
  });

  it.each([
    ['lowercase', 'rock-01'],
    ['too short', 'AB'],
    ['spaces', 'ROCK 01'],
    ['symbols', 'ROCK_01!'],
  ])('rejects an event code that is %s', async (_label, code) => {
    expect(await sqlErrorCode(...insertEventSql({ code }))).toBe(CHECK_VIOLATION);
  });

  it('rejects an event code longer than 32 characters', async () => {
    // VARCHAR(32) rejects it before the CHECK runs, with "value too long".
    expect(await sqlErrorCode(...insertEventSql({ code: 'A'.repeat(33) }))).toBe(VALUE_TOO_LONG);
  });

  it('accepts the boundary values for price and seats', async () => {
    await testPool.query(
      ...insertEventSql({ code: 'FREE-01', price_cents: 0, seats_available: 0 }),
    );
    await testPool.query(
      ...insertEventSql({ code: 'MAX-01', price_cents: 10_000_000, seats_available: 100_000 }),
    );
  });

  it.each([
    ['negative price', { price_cents: -1 }],
    ['price above 10,000,000 cents', { price_cents: 10_000_001 }],
    ['negative seats', { seats_available: -1 }],
    ['seats above 100,000', { seats_available: 100_001 }],
    ['blank name', { name: '   ' }],
    ['blank venue', { venue: '' }],
  ])('rejects %s', async (_label, overrides) => {
    expect(await sqlErrorCode(...insertEventSql(overrides))).toBe(CHECK_VIOLATION);
  });

  it('rejects a category outside the allowed list', async () => {
    expect(await sqlErrorCode(...insertEventSql({ category: 'circus' }))).toBe(INVALID_ENUM_VALUE);
  });

  it('allows every category from the design', async () => {
    const categories = ['concert', 'conference', 'sports', 'theatre', 'other'];
    for (const [index, category] of categories.entries()) {
      await testPool.query(...insertEventSql({ code: `CAT-${index}`, category }));
    }
  });
});
