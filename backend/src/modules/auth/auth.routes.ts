import { Router } from 'express';
import { validateBody } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

/** /api/auth routes. Controllers stay thin: parse, call the service, send the result. */
export function createAuthRouter(auth: AuthService): Router {
  const router = Router();

  router.post('/register', validateBody(registerSchema), async (req, res) => {
    const result = await auth.register(req.body);
    res.status(201).json(result);
  });

  router.post('/login', validateBody(loginSchema), async (req, res) => {
    const result = await auth.login(req.body);
    res.status(200).json(result);
  });

  return router;
}
