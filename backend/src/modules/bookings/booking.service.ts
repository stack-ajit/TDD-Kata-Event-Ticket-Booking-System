import { AppError } from '../../errors/app-error.js';
import type { BookingRecord, BookingRepository } from './booking.repository.js';

/** The booking as the API returns it. */
export interface BookingResponse {
  id: string;
  event: { id: string; code: string; name: string; startsAt: string };
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
}

/**
 * Maps a stored booking to the API shape. The total is BIGINT in the
 * database; its maximum (10^12) is far below Number.MAX_SAFE_INTEGER.
 */
export function toBookingResponse(booking: BookingRecord): BookingResponse {
  return {
    id: booking.id,
    event: {
      id: booking.event.id,
      code: booking.event.code,
      name: booking.event.name,
      startsAt: booking.event.startsAt.toISOString(),
    },
    tickets: booking.tickets,
    unitPriceCents: booking.unitPriceCents,
    totalPriceCents: Number(booking.totalPriceCents),
    status: booking.status,
    bookedAt: booking.bookedAt.toISOString(),
  };
}

export interface BookingService {
  book(userId: string, eventId: string, tickets: number): Promise<BookingResponse>;
}

export interface BookingServiceDependencies {
  bookings: BookingRepository;
  clock?: () => Date;
}

export function createBookingService({
  bookings,
  clock = () => new Date(),
}: BookingServiceDependencies): BookingService {
  return {
    async book(userId, eventId, tickets) {
      const booking = await bookings.book({ userId, eventId, tickets, now: clock() });
      if (!booking) throw new AppError(404, 'NOT_FOUND', 'Event not found.');
      return toBookingResponse(booking);
    },
  };
}
