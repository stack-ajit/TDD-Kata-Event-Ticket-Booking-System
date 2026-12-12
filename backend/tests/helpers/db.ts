import pg from 'pg';
import { testDatabaseUrl } from './database-urls.js';

/**
 * A raw SQL connection to the test database. Constraint tests use plain SQL on
 * purpose: they prove the database rejects bad data even if application code
 * is bypassed or buggy.
 */
export const testPool = new pg.Pool({ connectionString: testDatabaseUrl() });

/** Postgres error codes the constraint tests expect. */
export const PG_ERROR = {
  UNIQUE_VIOLATION: '23505',
  CHECK_VIOLATION: '23514',
  FOREIGN_KEY_VIOLATION: '23503',
  INVALID_ENUM_VALUE: '22P02',
  VALUE_TOO_LONG: '22001',
} as const;

/** Empties every application table, so each test starts from a clean database. */
export async function resetDatabase(): Promise<void> {
  const { rows } = await testPool.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
  );
  if (rows.length === 0) return;
  const tables = rows.map((row) => `"${row.tablename}"`).join(', ');
  await testPool.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}

/**
 * Runs a statement that should fail and returns the Postgres error code
 * (for example 23505 unique violation, 23514 check violation).
 */
export async function sqlErrorCode(sql: string, params: unknown[] = []): Promise<string> {
  try {
    await testPool.query(sql, params);
  } catch (error) {
    return (error as { code?: string }).code ?? 'NO_CODE';
  }
  return 'NO_ERROR';
}
