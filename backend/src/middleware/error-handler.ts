import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

/** True for the SyntaxError express.json() raises on an unparsable body. */
function isMalformedJson(error: unknown): boolean {
  return error instanceof SyntaxError && 'type' in error && error.type === 'entity.parse.failed';
}

/**
 * Last middleware in the chain. Known errors keep their status and code;
 * anything unexpected is logged and hidden behind a generic 500 so no
 * stack traces or internal details reach the client.
 */
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details },
    });
    return;
  }

  if (isMalformedJson(error)) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON.', details: [] },
    });
    return;
  }

  console.error(error);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', details: [] },
  });
};
