import { AppError } from '../../errors/app-error.js';
import { eventNotFound } from '../events/event.service.js';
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

/** A booking in the caller's own list: adds cancellation details. */
export interface MyBookingResponse extends BookingResponse {
  cancelledAt: string | null;
  /** True while the booking is confirmed and its event has not started. */
  canCancel: boolean;
}

export function toMyBookingResponse(booking: BookingRecord, now: Date): MyBookingResponse {
  return {
    ...toBookingResponse(booking),
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
    canCancel: booking.status === 'confirmed' && booking.event.startsAt.getTime() > now.getTime(),
  };
}

export interface BookingService {
  book(userId: string, eventId: string, tickets: number): Promise<BookingResponse>;
  listMine(userId: string): Promise<MyBookingResponse[]>;
  cancel(userId: string, bookingId: string): Promise<MyBookingResponse>;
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
    async listMine(userId) {
      const now = clock();
      return (await bookings.listForUser(userId)).map((b) => toMyBookingResponse(b, now));
    },

    async cancel(userId, bookingId) {
      const now = clock();
      const result = await bookings.cancel({ bookingId, userId, now });
      switch (result.kind) {
        case 'cancelled':
          return toMyBookingResponse(result.booking, now);
        case 'not_found':
          throw new AppError(404, 'NOT_FOUND', 'Booking not found.');
        case 'not_owner':
          throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own bookings.');
        case 'already_cancelled':
          throw new AppError(409, 'ALREADY_CANCELLED', 'This booking is already cancelled.');
        case 'started':
          throw new AppError(409, 'EVENT_STARTED', 'This event has already started.');
      }
    },

    async book(userId, eventId, tickets) {
      const result = await bookings.book({ userId, eventId, tickets, now: clock() });
      switch (result.kind) {
        case 'booked':
          return toBookingResponse(result.booking);
        case 'not_found':
          throw eventNotFound();
        case 'started':
          throw new AppError(409, 'EVENT_STARTED', 'This event has already started.');
        case 'insufficient_seats':
          throw new AppError(409, 'INSUFFICIENT_SEATS', seatsLeftMessage(result.seatsAvailable));
        case 'unknown_user':
          throw new AppError(401, 'UNAUTHENTICATED', 'This account no longer exists.');
      }
    },
  };
}

function seatsLeftMessage(seats: number): string {
  if (seats === 0) return 'This event is sold out.';
  return seats === 1 ? 'Only 1 seat is available.' : `Only ${seats} seats are available.`;
}
