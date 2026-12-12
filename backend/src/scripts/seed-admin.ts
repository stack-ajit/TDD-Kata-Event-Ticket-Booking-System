import 'dotenv/config';
import { ConfigError } from '../config/env.js';
import { createPrismaClient } from '../db/prisma.js';
import { createBcryptHasher } from '../lib/password.js';
import { loadSeedConfig, seedAdmin, SeedError } from '../seed/admin-seed.js';

/**
 * `npm run db:seed`: creates the first admin from ADMIN_* in backend/.env.
 * Prints only the email and the outcome, never the password.
 */
async function main(): Promise<number> {
  let config;
  try {
    config = loadSeedConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return 1;
    }
    throw error;
  }

  const prisma = createPrismaClient(config.databaseUrl);
  try {
    await seedAdmin({
      prisma,
      hasher: createBcryptHasher(config.bcryptCost),
      admin: config.admin,
      log: (line) => console.info(line),
    });
    return 0;
  } catch (error) {
    if (error instanceof SeedError) {
      console.error(error.message);
      return 1;
    }
    console.error('Seeding failed:', error instanceof Error ? error.message : error);
    return 1;
  } finally {
    await prisma.$disconnect();
  }
}

process.exitCode = await main();
