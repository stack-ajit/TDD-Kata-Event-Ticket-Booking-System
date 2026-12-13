import { describe, expect, it } from 'vitest';
import { createEventSchema } from '../../../src/modules/events/event.schemas.js';
import { checkDemoTarget, DEMO_EVENTS, demoEventStart } from '../../../src/seed/demo-seed.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');

describe('demo events', () => {
  it('has six events covering every category, a free one, and one nearly sold out', () => {
    expect(DEMO_EVENTS).toHaveLength(6);
    expect(new Set(DEMO_EVENTS.map((event) => event.category))).toEqual(
      new Set(['concert', 'conference', 'sports', 'theatre', 'other']),
    );
    expect(DEMO_EVENTS.some((event) => event.priceCents === 0)).toBe(true);
    expect(
      DEMO_EVENTS.some((event) => event.seatsAvailable > 0 && event.seatsAvailable <= 10),
    ).toBe(true);
    expect(new Set(DEMO_EVENTS.map((event) => event.code)).size).toBe(6);
    for (const event of DEMO_EVENTS) expect(event.code).toMatch(/^DEMO-/);
  });

  it('passes the same validation as POST /api/events', () => {
    for (const event of DEMO_EVENTS) {
      const body = {
        code: event.code,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: demoEventStart(event, new Date()).toISOString(),
        priceCents: event.priceCents,
        seatsAvailable: event.seatsAvailable,
      };
      expect(createEventSchema.safeParse(body).success, event.code).toBe(true);
    }
  });

  it('starts each event that many days after the run, at its UTC time', () => {
    const event = { ...DEMO_EVENTS[0]!, daysFromNow: 7, utcTime: '13:00' };
    expect(demoEventStart(event, NOW).toISOString()).toBe('2099-01-08T13:00:00.000Z');
  });
});

describe('where the demo seed may write', () => {
  const dev = 'postgresql://ticketing:ticketing@localhost:5432/ticketing';
  const test = 'postgresql://ticketing:ticketing@localhost:5432/ticketing_test';

  it('returns the database URL for the development database', () => {
    expect(checkDemoTarget({ DATABASE_URL: dev, TEST_DATABASE_URL: test })).toBe(dev);
  });

  it('requires DATABASE_URL', () => {
    expect(() => checkDemoTarget({ TEST_DATABASE_URL: test })).toThrow('DATABASE_URL is required');
  });

  it('refuses the test database, so demo data never mixes with test data', () => {
    expect(() => checkDemoTarget({ DATABASE_URL: test, TEST_DATABASE_URL: test })).toThrow(
      'DATABASE_URL points at the test database (TEST_DATABASE_URL). Refusing to add demo events there.',
    );
  });
});
