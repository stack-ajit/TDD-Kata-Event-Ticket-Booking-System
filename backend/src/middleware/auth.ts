import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error.js';
import { InvalidTokenError, type TokenService, type TokenSubject } from '../lib/tokens.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by authenticate() once the token's signature, expiry and claims check out. */
      user?: TokenSubject;
    }
  }
}

const BEARER = /^Bearer[ ]+(\S+)[ ]*$/i;

const authenticationRequired = () =>
  new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');

/**
 * Requires `Authorization: Bearer <token>`. Verifies the token (HS256 only,
 * signature, expiry, claims) and puts the user on req.user. Any problem → 401.
 */
export function authenticate(tokens: TokenService): RequestHandler {
  return async (req, _res, next) => {
    const match = BEARER.exec(req.headers.authorization ?? '');
    if (!match) {
      next(authenticationRequired());
      return;
    }
    try {
      req.user = await tokens.verify(match[1] as string);
      next();
    } catch (error) {
      next(
        error instanceof InvalidTokenError
          ? new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired token.')
          : error,
      );
    }
  };
}

/**
 * Must run after authenticate(). No user → 401 (fail closed); wrong role → 403.
 */
export function requireRole(role: TokenSubject['role']): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(authenticationRequired());
      return;
    }
    if (req.user.role !== role) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to do this.'));
      return;
    }
    next();
  };
}
