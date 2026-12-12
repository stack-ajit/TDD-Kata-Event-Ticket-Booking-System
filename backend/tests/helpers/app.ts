import type { Express } from 'express';
import { createApp } from '../../src/app.js';
import type { AppConfig } from '../../src/config/env.js';
import { testDatabaseUrl } from './database-urls.js';
import { testPrisma } from './prisma.js';

/** Config used by HTTP tests. bcrypt cost 4 keeps hashing fast in tests. */
export const TEST_CONFIG: AppConfig = {
  port: 0,
  databaseUrl: testDatabaseUrl(),
  jwtSecret: 'test-secret-that-is-long-enough-for-hs256-signing',
  jwtExpiresInSeconds: 3600,
  bcryptCost: 4,
  corsOrigin: 'http://localhost:5173',
  // High enough that ordinary HTTP tests never hit it; rate-limit.test.ts sets its own.
  authRateLimit: { windowMs: 60_000, max: 10_000 },
  docsEnabled: true,
};

/**
 * The real app, wired to the test database and test config. Pass a clock to
 * freeze "now", so tests about upcoming events never depend on the real time.
 */
export function createTestApp(options: { clock?: () => Date } = {}): Express {
  return createApp({ prisma: testPrisma, config: TEST_CONFIG, ...options });
}
