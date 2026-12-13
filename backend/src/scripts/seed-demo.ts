import 'dotenv/config';
import { createPrismaClient } from '../db/prisma.js';
import { checkDemoTarget, seedDemoEvents } from '../seed/demo-seed.js';

/**
 * `npm run db:seed:demo`: adds six sample events to the development
 * database so a fresh app has something to browse. Optional; never needed
 * by the tests.
 */
async function main(): Promise<number> {
  let url: string;
  try {
    url = checkDemoTarget(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  }

  const prisma = createPrismaClient(url);
  try {
    await seedDemoEvents({ prisma, now: new Date(), log: (line) => console.info(line) });
    return 0;
  } catch (error) {
    console.error('Demo seeding failed:', error instanceof Error ? error.message : error);
    return 1;
  } finally {
    await prisma.$disconnect();
  }
}

process.exitCode = await main();
