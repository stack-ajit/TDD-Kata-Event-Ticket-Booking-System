import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { DEFAULT_DATABASE_URL } from './tests/helpers/database-urls.js';

/**
 * Prisma CLI configuration (migrate, generate).
 * DATABASE_URL comes from backend/.env; without it, the docker-compose default is used.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL },
});
