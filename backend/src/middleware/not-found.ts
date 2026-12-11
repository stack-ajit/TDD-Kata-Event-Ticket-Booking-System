import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';

/** Runs after every route: anything that reaches it matched no route. */
export const notFound: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found.`));
};
