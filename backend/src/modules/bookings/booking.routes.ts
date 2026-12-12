import { Router } from 'express';
import type { TokenService } from '../../lib/tokens.js';
import { authenticate } from '../../middleware/auth.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { eventIdParamsSchema } from '../events/event.schemas.js';
import { createBookingController } from './booking.controller.js';
import { bookTicketsSchema, bookingIdParamsSchema } from './booking.schemas.js';
import type { BookingService } from './booking.service.js';

/** Booking routes, mounted at /api. Any logged-in user can book, admins included. */
export function createBookingsRouter(bookings: BookingService, tokens: TokenService): Router {
  const controller = createBookingController(bookings);
  const router = Router();

  router.post(
    '/events/:id/book',
    authenticate(tokens),
    validateParams(eventIdParamsSchema),
    validateBody(bookTicketsSchema),
    controller.book,
  );

  // The user always comes from the token, never from the request.
  router.get('/bookings/me', authenticate(tokens), controller.listMine);

  router.post(
    '/bookings/:id/cancel',
    authenticate(tokens),
    validateParams(bookingIdParamsSchema),
    controller.cancel,
  );

  return router;
}
