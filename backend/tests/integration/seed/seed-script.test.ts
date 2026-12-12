import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from '../../helpers/database-urls.js';
import { resetDatabase, testPool } from '../../helpers/db.js';

const PASSWORD = 'Str0ng-Admin-Passw0rd';

/** Runs the real `npm run db:seed` entry point against the test database. */
function runSeed(overrides: Record<string, string> = {}) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'src/scripts/seed-admin.ts'], {
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl(),
      BCRYPT_COST: '4',
      ADMIN_NAME: 'Site Admin',
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: PASSWORD,
      ...overrides,
    },
    encoding: 'utf8',
    timeout: 15_000,
  });
}

describe('seed script (npm run db:seed)', () => {
  beforeAll(resetDatabase);
  afterAll(async () => {
    await resetDatabase();
    await testPool.end();
  });

  it('creates the admin, then reports it already exists on a second run', () => {
    const first = runSeed();
    expect(first.status).toBe(0);
    expect(first.stdout).toMatch(/created/i);

    const second = runSeed();
    expect(second.status).toBe(0);
    expect(second.stdout).toMatch(/already exists/i);

    for (const output of [first.stdout, first.stderr, second.stdout, second.stderr]) {
      expect(output).not.toContain(PASSWORD);
    }
  }, 30_000);

  it('exits with code 1 for a weak password without printing it', () => {
    const weak = 'weakpassword';
    const result = runSeed({ ADMIN_EMAIL: 'other@example.com', ADMIN_PASSWORD: weak });

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/ADMIN_PASSWORD/);
    expect(result.stdout + result.stderr).not.toContain(weak);
  }, 20_000);
});
