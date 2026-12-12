import 'dotenv/config';
import { execSync } from 'node:child_process';
import { testDatabaseUrl } from './database-urls.js';

/**
 * Runs once before the whole test run: applies every migration to the test
 * database so tests always see the current schema.
 */
export default function setup(): void {
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
  });
}
