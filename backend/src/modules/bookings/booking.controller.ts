import type { RequestHandler } from 'express';
import type { BookingService } from './booking.service.js';

/** HTTP handlers for bookings. authenticate() has already set req.user. */
export function createBookingController(bookings: BookingService) {
  const book: RequestHandler = async (req, res) => {
    const booking = await bookings.book(req.user!.id, req.params.id as string, req.body.tickets);
    res.status(201).json(booking);
  };

  return { book };
}
