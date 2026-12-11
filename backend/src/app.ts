import express, { type Express } from 'express';
import { errorHandler } from './middleware/error-handler.js';

/**
 * Builds the Express application without starting a server.
 * Tests pass the returned app straight to Supertest; server.ts calls listen().
 */
export function createApp(): Express {
  const app = express();

  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found.`,
        details: [],
      },
    });
  });

  app.use(errorHandler);

  return app;
}
