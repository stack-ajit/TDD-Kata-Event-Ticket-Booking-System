import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../src/errors/app-error.js';
import { errorHandler } from '../../src/middleware/error-handler.js';

/** A throwaway app with one route that throws the given error. */
function appThrowing(error: unknown) {
  const app = express();
  app.get('/boom', () => {
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('maps an AppError to its status and the standard error shape', async () => {
    const error = new AppError(
      409,
      'DUPLICATE_EVENT_CODE',
      'Event code ROCK-01 is already in use.',
    );

    const response = await request(appThrowing(error)).get('/boom');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'DUPLICATE_EVENT_CODE',
        message: 'Event code ROCK-01 is already in use.',
        details: [],
      },
    });
  });

  it('includes field details when the AppError has them', async () => {
    const details = [{ field: 'tickets', message: 'Must be a whole number of at least 1.' }];
    const error = new AppError(400, 'VALIDATION_ERROR', 'Request is invalid.', details);

    const response = await request(appThrowing(error)).get('/boom');

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(details);
  });

  it('hides unexpected errors behind a generic 500 with no stack trace', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await request(appThrowing(new Error('db password is hunter2'))).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', details: [] },
    });
    expect(JSON.stringify(response.body)).not.toContain('hunter2');
    expect(logError).toHaveBeenCalled();
    logError.mockRestore();
  });
});
