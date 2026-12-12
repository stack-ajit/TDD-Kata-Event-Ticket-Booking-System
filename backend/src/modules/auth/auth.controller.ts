import type { RequestHandler } from 'express';
import type { AuthService } from './auth.service.js';

/**
 * HTTP handlers for /api/auth. Bodies arrive already validated by
 * validateBody; handlers only call the service and choose the status code.
 */
export function createAuthController(auth: AuthService) {
  const register: RequestHandler = async (req, res) => {
    res.status(201).json(await auth.register(req.body));
  };

  const login: RequestHandler = async (req, res) => {
    res.status(200).json(await auth.login(req.body));
  };

  return { register, login };
}
