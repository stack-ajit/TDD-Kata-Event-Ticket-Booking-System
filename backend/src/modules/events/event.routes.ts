import { Router } from 'express';
import type { TokenService } from '../../lib/tokens.js';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { createEventController } from './event.controller.js';
import {
  addSeatsSchema,
  createEventSchema,
  eventIdParamsSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from './event.schemas.js';
import type { EventService } from './event.service.js';

/**
 * /api/events routes. Every route needs a valid token (authenticate first,
 * so a bad token is 401 before any role check). Reads are open to any role
 * (Q1); writes also need admin (403).
 */
export function createEventsRouter(events: EventService, tokens: TokenService): Router {
  const controller = createEventController(events);
  const router = Router();
  const adminOnly = [authenticate(tokens), requireRole('admin')];

  const validId = validateParams(eventIdParamsSchema);

  router.get('/', authenticate(tokens), controller.list);
  // Registered before any /:id route, so "search" is never read as an event id.
  router.get(
    '/search',
    authenticate(tokens),
    validateQuery(searchEventsQuerySchema),
    controller.search,
  );
  router.post('/', ...adminOnly, validateBody(createEventSchema), controller.create);
  router.put('/:id', ...adminOnly, validId, validateBody(updateEventSchema), controller.update);
  router.delete('/:id', ...adminOnly, validId, controller.remove);
  router.post(
    '/:id/add-seats',
    ...adminOnly,
    validId,
    validateBody(addSeatsSchema),
    controller.addSeats,
  );

  return router;
}
