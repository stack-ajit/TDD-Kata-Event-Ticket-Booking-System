import { rateLimit } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

/**
 * Per-IP request limit with an in-memory store (fine for one server process;
 * several instances would need a shared store such as Redis). Over the limit,
 * the error goes through the central error handler so the body keeps the
 * standard { error: { code, message, details } } shape.
 */
export function createRateLimiter(options: { windowMs: number; max: number }): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'Too many requests. Please try again later.'));
    },
  });
}
