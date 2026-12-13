import type { PrismaClient } from '../db/prisma.js';

/** A sample event for `npm run db:seed:demo`, so a fresh app has something to show. */
export interface DemoEvent {
  code: string;
  name: string;
  venue: string;
  category: 'concert' | 'conference' | 'sports' | 'theatre' | 'other';
  /** Whole days after the seed runs, so the events are always upcoming. */
  daysFromNow: number;
  /** Start time in UTC as "HH:MM" (13:00 UTC is 6:30 pm in India). */
  utcTime: string;
  priceCents: number;
  seatsAvailable: number;
}

export const DEMO_EVENTS: DemoEvent[] = [
  {
    code: 'DEMO-ROCK',
    name: 'Rock Night Live',
    venue: 'NSCI Dome, Mumbai',
    category: 'concert',
    daysFromNow: 7,
    utcTime: '13:00',
    priceCents: 150_000,
    seatsAvailable: 120,
  },
  {
    code: 'DEMO-JAZZ',
    name: 'Jazz by the Bay',
    venue: 'Blue Frog, Mumbai',
    category: 'concert',
    daysFromNow: 10,
    utcTime: '14:30',
    priceCents: 99_950,
    seatsAvailable: 8,
  },
  {
    code: 'DEMO-DEVCONF',
    name: 'DevConf India',
    venue: 'Bangalore International Centre',
    category: 'conference',
    daysFromNow: 21,
    utcTime: '03:30',
    priceCents: 500_000,
    seatsAvailable: 400,
  },
  {
    code: 'DEMO-CRICKET',
    name: 'Cricket League Final',
    venue: 'Wankhede Stadium, Mumbai',
    category: 'sports',
    daysFromNow: 14,
    utcTime: '14:00',
    priceCents: 250_000,
    seatsAvailable: 2_500,
  },
  {
    code: 'DEMO-HAMLET',
    name: 'Hamlet',
    venue: 'Prithvi Theatre, Mumbai',
    category: 'theatre',
    daysFromNow: 30,
    utcTime: '13:30',
    priceCents: 60_000,
    seatsAvailable: 60,
  },
  {
    code: 'DEMO-OPENMIC',
    name: 'Community Open Mic',
    venue: 'Canvas Laugh Club, Mumbai',
    category: 'other',
    daysFromNow: 5,
    utcTime: '15:00',
    priceCents: 0,
    seatsAvailable: 45,
  },
];

/** The day `daysFromNow` after `now` (in UTC), at the event's UTC time. */
export function demoEventStart(event: DemoEvent, now: Date): Date {
  const [hours = 0, minutes = 0] = event.utcTime.split(':').map(Number);
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + event.daysFromNow,
      hours,
      minutes,
    ),
  );
}

export interface SeedDemoOptions {
  prisma: PrismaClient;
  now: Date;
  log: (line: string) => void;
}

/**
 * Adds the demo events whose codes are not taken yet. Safe to run again:
 * existing events (demo or not) are never changed, so bookings and admin
 * edits are kept.
 */
export async function seedDemoEvents({
  prisma,
  now,
  log,
}: SeedDemoOptions): Promise<{ created: number; skipped: number }> {
  const { count } = await prisma.event.createMany({
    data: DEMO_EVENTS.map((event) => ({
      code: event.code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAt: demoEventStart(event, now),
      priceCents: event.priceCents,
      seatsAvailable: event.seatsAvailable,
    })),
    skipDuplicates: true,
  });
  const skipped = DEMO_EVENTS.length - count;
  log(`${count} demo events created; ${skipped} already existed.`);
  return { created: count, skipped };
}

/** The database to seed. Refuses the test database, so demo data never mixes with test data. */
export function checkDemoTarget(env: Record<string, string | undefined>): string {
  const url = env.DATABASE_URL?.trim();
  if (!url) throw new Error('DATABASE_URL is required.');
  if (env.TEST_DATABASE_URL && url === env.TEST_DATABASE_URL.trim()) {
    throw new Error(
      'DATABASE_URL points at the test database (TEST_DATABASE_URL). Refusing to add demo events there.',
    );
  }
  return url;
}
