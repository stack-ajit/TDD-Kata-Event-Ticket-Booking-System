import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import { AppError } from '../errors/app-error.js';

/** One detail per invalid field; an unknown-fields issue becomes one detail per key. */
function validationError(error: ZodError): AppError {
  const details = error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => ({
          field: [...issue.path, key].join('.'),
          message: 'Unknown field.',
        }))
      : [{ field: issue.path.join('.'), message: issue.message }],
  );
  return new AppError(400, 'VALIDATION_ERROR', 'Request is invalid.', details);
}

/**
 * Validates req.body against a Zod schema. On success the parsed (trimmed,
 * normalised) value replaces req.body; on failure it raises 400
 * VALIDATION_ERROR with one detail per invalid field.
 */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      next(validationError(result.error));
      return;
    }
    req.body = result.data;
    next();
  };
}

/** Validates route parameters, such as a UUID :id, with the same error shape. */
export function validateParams(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);
    next(result.success ? undefined : validationError(result.error));
  };
}

/**
 * Validates the query string. Express 5 makes req.query read-only, so the
 * parsed value is stored on res.locals.query for the handler to use.
 */
export function validateQuery(schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(validationError(result.error));
      return;
    }
    res.locals.query = result.data;
    next();
  };
}
