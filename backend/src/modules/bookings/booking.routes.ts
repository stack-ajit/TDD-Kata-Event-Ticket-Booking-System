import { Router } from 'express';
import type { TokenService } from '../../lib/tokens.js';
import { authenticate } from '../../middleware/auth.js';
import { createBookingController } from './booking.controller.js';
import type { BookingService } from './booking.service.js';

/** Booking routes, mounted at /api. Any logged-in user can book, admins included. */
export function createBookingsRouter(bookings: BookingService, tokens: TokenService): Router {
  const controller = createBookingController(bookings);
  const router = Router();

  router.post('/events/:id/book', authenticate(tokens), controller.book);

  return router;
}
