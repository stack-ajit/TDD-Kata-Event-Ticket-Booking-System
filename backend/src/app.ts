import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config/env.js';
import type { PrismaClient } from './db/prisma.js';
import { createDocsRouter } from './docs/docs.routes.js';
import { createBcryptHasher } from './lib/password.js';
import { createJwtTokenService } from './lib/tokens.js';
import { BODY_LIMIT_KB, errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createRateLimiter } from './middleware/rate-limit.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createPrismaBookingRepository } from './modules/bookings/booking.repository.js';
import { createBookingsRouter } from './modules/bookings/booking.routes.js';
import { createBookingService } from './modules/bookings/booking.service.js';
import { createPrismaUserRepository } from './modules/auth/user.repository.js';
import { createPrismaEventRepository } from './modules/events/event.repository.js';
import { createEventsRouter } from './modules/events/event.routes.js';
import { createEventService } from './modules/events/event.service.js';

export interface AppDependencies {
  prisma: PrismaClient;
  config: AppConfig;
  /** Source of "now". Tests freeze it; production uses the real time. */
  clock?: () => Date;
}

/**
 * Builds the Express application without starting a server, wiring every
 * layer from its dependencies. Tests pass the test database and test config;
 * server.ts passes the real ones and calls listen().
 */
export function createApp({ prisma, config, clock = () => new Date() }: AppDependencies): Express {
  const tokens = createJwtTokenService(config.jwtSecret, config.jwtExpiresInSeconds);
  const auth = createAuthService({
    users: createPrismaUserRepository(prisma),
    hasher: createBcryptHasher(config.bcryptCost),
    tokens,
  });
  const events = createEventService({ events: createPrismaEventRepository(prisma), clock });
  const bookings = createBookingService({
    bookings: createPrismaBookingRepository(prisma),
    clock,
  });

  const app = express();

  // helmet also removes X-Powered-By. CORS only tells browsers which origin
  // may read responses; it is not authentication, so routes still need tokens.
  app.use(helmet());
  app.use(
    cors({
      // An array makes cors echo the origin only when it matches; a plain
      // string would be sent to every caller, whatever their origin.
      origin: [config.corsOrigin],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: `${BODY_LIMIT_KB}kb` }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Public on purpose (the contract, not data). DOCS_ENABLED=false removes it.
  if (config.docsEnabled) {
    app.use('/api/docs', createDocsRouter());
  }

  app.use('/api/auth', createRateLimiter(config.authRateLimit), createAuthRouter(auth));

  app.use('/api/events', createEventsRouter(events, tokens));
  app.use('/api', createBookingsRouter(bookings, tokens));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
