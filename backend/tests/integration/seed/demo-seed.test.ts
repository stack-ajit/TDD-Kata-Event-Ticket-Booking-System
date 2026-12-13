import { spawnSync } from 'node:child_process';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { DEMO_EVENTS, seedDemoEvents } from '../../../src/seed/demo-seed.js';
import { testDatabaseUrl } from '../../helpers/database-urls.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertBooking, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

const NOW = new Date('2099-01-01T12:00:00.000Z');

function seed() {
  const logs: string[] = [];
  const result = seedDemoEvents({ prisma: testPrisma, now: NOW, log: (line) => logs.push(line) });
  return { result, logs };
}

// One clean-up for the whole file: both groups below share the pool.
afterAll(async () => {
  await resetDatabase();
  await testPrisma.$disconnect();
  await testPool.end();
});

describe('seedDemoEvents', () => {
  beforeEach(resetDatabase);

  it('creates the six demo events in the future', async () => {
    const { result, logs } = seed();

    await expect(result).resolves.toEqual({ created: 6, skipped: 0 });
    const { rows } = await testPool.query<{ code: string; starts_at: Date }>(
      'SELECT code, starts_at FROM events ORDER BY code',
    );
    expect(rows.map((row) => row.code)).toEqual(DEMO_EVENTS.map((e) => e.code).sort());
    for (const row of rows) expect(row.starts_at.getTime()).toBeGreaterThan(NOW.getTime());
    expect(logs.join('\n')).toContain('6 demo events created');
  });

  it('is safe to run again and leaves events people have booked or changed alone', async () => {
    await seed().result;
    const first = DEMO_EVENTS[0]!;
    await testPool.query('UPDATE events SET seats_available = 3, name = $2 WHERE code = $1', [
      first.code,
      'Renamed by an admin',
    ]);

    const { result, logs } = seed();

    await expect(result).resolves.toEqual({ created: 0, skipped: 6 });
    const { rows } = await testPool.query(
      'SELECT name, seats_available FROM events WHERE code = $1',
      [first.code],
    );
    expect(rows[0]).toEqual({ name: 'Renamed by an admin', seats_available: 3 });
    expect(logs.join('\n')).toContain('6 already existed');
  });

  it('does not touch other events or bookings', async () => {
    const own = await insertEvent({ code: 'MY-OWN-EVENT' });
    await insertBooking(own, { tickets: 2 });

    await seed().result;

    const { rows } = await testPool.query('SELECT COUNT(*)::int AS n FROM bookings');
    expect(rows[0].n).toBe(1);
    const own2 = await testPool.query('SELECT seats_available FROM events WHERE code = $1', [
      'MY-OWN-EVENT',
    ]);
    expect(own2.rows).toHaveLength(1);
  });
});

describe('demo seed script (npm run db:seed:demo)', () => {
  beforeEach(resetDatabase);

  const run = (env: Record<string, string>) =>
    spawnSync(process.execPath, ['--import', 'tsx', 'src/scripts/seed-demo.ts'], {
      env: { ...process.env, ...env },
      encoding: 'utf8',
      timeout: 15_000,
    });

  it('adds the demo events to the database it is given', async () => {
    const result = run({
      DATABASE_URL: testDatabaseUrl(),
      TEST_DATABASE_URL: 'postgresql://elsewhere/not_this_one',
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('6 demo events created');
    const { rows } = await testPool.query('SELECT COUNT(*)::int AS n FROM events');
    expect(rows[0].n).toBe(6);
  }, 30_000);

  it('refuses the test database with exit code 1 and changes nothing', async () => {
    const result = run({ DATABASE_URL: testDatabaseUrl(), TEST_DATABASE_URL: testDatabaseUrl() });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Refusing to add demo events there.');
    const { rows } = await testPool.query('SELECT COUNT(*)::int AS n FROM events');
    expect(rows[0].n).toBe(0);
  }, 30_000);
});
