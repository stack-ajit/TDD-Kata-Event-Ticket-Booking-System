import type { RequestHandler } from 'express';
import type { BookingService } from './booking.service.js';

/** HTTP handlers for bookings. authenticate() has already set req.user. */
export function createBookingController(bookings: BookingService) {
  const book: RequestHandler = async (req, res) => {
    const booking = await bookings.book(req.user!.id, req.params.id as string, req.body.tickets);
    res.status(201).json(booking);
  };

  const listMine: RequestHandler = async (req, res) => {
    res.status(200).json({ data: await bookings.listMine(req.user!.id) });
  };

  const cancel: RequestHandler = async (req, res) => {
    res.status(200).json(await bookings.cancel(req.user!.id, req.params.id as string));
  };

  return { book, listMine, cancel };
}
