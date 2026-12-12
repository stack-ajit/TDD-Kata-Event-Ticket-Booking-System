import { z } from 'zod';
import { seatCount } from '../events/event.schemas.js';

/** POST /api/events/:id/book body (BR-02); the database CHECK enforces the same range. */
export const bookTicketsSchema = z.strictObject({ tickets: seatCount('Tickets') });

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;

/** :id on /api/bookings/:id routes. */
export const bookingIdParamsSchema = z.object({
  id: z.uuid({ error: 'Booking id must be a UUID.' }),
});
