/** As the API sends them (see BookingStatus in backend/openapi.yaml). */
export const BOOKING_STATUSES = ['confirmed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** POST /api/events/:id/book answers with this. Money is in paise. */
export interface Booking {
  id: string;
  event: { id: string; code: string; name: string; startsAt: string };
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: number;
  status: BookingStatus;
  bookedAt: string;
}

/** A booking as GET /api/bookings/me lists it. */
export interface MyBooking extends Booking {
  cancelledAt: string | null;
  canCancel: boolean;
}

export const bookingKeys = {
  mine: ['bookings', 'me'] as const,
};
