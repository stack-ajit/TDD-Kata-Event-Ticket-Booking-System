import { z } from 'zod';
import { EVENT_LIMITS } from '../events/event.schemas.js';

/**
 * POST /api/events/:id/book body (BR-02). tickets must be a real JSON
 * integer: "2", 2.5, 0, negatives and null are all rejected. The upper
 * bound is the seat limit; the database CHECK enforces the same range.
 */
export const bookTicketsSchema = z.strictObject({
  tickets: z
    .number({ error: 'Tickets must be a whole number.' })
    .int({ error: 'Tickets must be a whole number.' })
    .min(1, { error: 'Tickets must be at least 1.' })
    .max(EVENT_LIMITS.maxSeats, {
      error: `Tickets must be at most ${EVENT_LIMITS.maxSeats}.`,
    }),
});

export type BookTicketsInput = z.infer<typeof bookTicketsSchema>;

/** :id on /api/bookings/:id routes. */
export const bookingIdParamsSchema = z.object({
  id: z.uuid({ error: 'Booking id must be a UUID.' }),
});
