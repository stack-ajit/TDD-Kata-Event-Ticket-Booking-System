import type { ErrorRequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

/** Largest JSON body express.json() accepts, in KB (app.ts uses the same value). */
export const BODY_LIMIT_KB = 10;

/** The `type` that express.json() (body-parser) puts on the errors it raises. */
function bodyParserErrorType(error: unknown): unknown {
  return typeof error === 'object' && error !== null && 'type' in error ? error.type : undefined;
}

/**
 * Bodies express.json() refuses before any route runs. They are client
 * mistakes, so they get a 4xx in the standard shape instead of the 500.
 */
const BODY_PARSER_ERRORS: Record<string, { status: number; code: string; message: string }> = {
  'entity.too.large': {
    status: 413,
    code: 'PAYLOAD_TOO_LARGE',
    message: `Request body must be at most ${BODY_LIMIT_KB} KB.`,
  },
  'charset.unsupported': {
    status: 415,
    code: 'UNSUPPORTED_MEDIA_TYPE',
    message: 'Request body must be JSON encoded as UTF-8.',
  },
};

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

  const type = bodyParserErrorType(error);
  const bodyError = typeof type === 'string' ? BODY_PARSER_ERRORS[type] : undefined;
  if (bodyError) {
    res.status(bodyError.status).json({
      error: { code: bodyError.code, message: bodyError.message, details: [] },
    });
    return;
  }

  console.error(error);
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', details: [] },
  });
};
