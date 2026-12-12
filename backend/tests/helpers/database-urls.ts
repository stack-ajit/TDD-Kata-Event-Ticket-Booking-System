/** Defaults that match docker-compose.yml, used when .env does not set them. */
export const DEFAULT_DATABASE_URL = 'postgresql://ticketing:ticketing@localhost:5432/ticketing';
export const DEFAULT_TEST_DATABASE_URL =
  'postgresql://ticketing:ticketing@localhost:5432/ticketing_test';

/** The database integration tests run against. Never the development database. */
export function testDatabaseUrl(): string {
  return process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DATABASE_URL;
}
