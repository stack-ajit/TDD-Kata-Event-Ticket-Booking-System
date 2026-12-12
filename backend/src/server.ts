import 'dotenv/config';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config/env.js';
import { createPrismaClient } from './db/prisma.js';

function main(): void {
  const config = loadConfig(process.env);
  const prisma = createPrismaClient(config.databaseUrl);
  createApp({ prisma, config }).listen(config.port, () => {
    console.info(`API listening on http://localhost:${config.port}`);
  });
}

try {
  main();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}
