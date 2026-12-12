import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../errors/app-error.js';

/**
 * Validates req.body against a Zod schema. On success the parsed (trimmed,
 * normalised, unknown-fields-stripped) value replaces req.body; on failure it
 * raises 400 VALIDATION_ERROR with one detail per invalid field.
 */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      next(new AppError(400, 'VALIDATION_ERROR', 'Request is invalid.', details));
      return;
    }
    req.body = result.data;
    next();
  };
}
