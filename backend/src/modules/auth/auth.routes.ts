import { Router } from 'express';
import { validateBody } from '../../middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

/** /api/auth routes: path, validation, handler. No logic lives here. */
export function createAuthRouter(auth: AuthService): Router {
  const controller = createAuthController(auth);
  const router = Router();

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);

  return router;
}
