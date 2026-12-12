import type { PrismaClient } from '../../db/prisma.js';

export interface BookingRecord {
  id: string;
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: bigint;
  status: 'confirmed' | 'cancelled';
  bookedAt: Date;
  event: { id: string; code: string; name: string; startsAt: Date };
}

export interface NewBooking {
  userId: string;
  eventId: string;
  tickets: number;
  now: Date;
}

/** What happened to a booking attempt. Anything but 'booked' changed nothing. */
export type BookResult =
  | { kind: 'booked'; booking: BookingRecord }
  | { kind: 'not_found' }
  | { kind: 'started' }
  | { kind: 'insufficient_seats'; seatsAvailable: number };

/** Data access for bookings. Services depend on this interface, not on Prisma. */
export interface BookingRepository {
  book(booking: NewBooking): Promise<BookResult>;
}

export function createPrismaBookingRepository(prisma: PrismaClient): BookingRepository {
  return {
    book: ({ userId, eventId, tickets, now }) =>
      prisma.$transaction(async (tx): Promise<BookResult> => {
        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) return { kind: 'not_found' };
        if (event.startsAt.getTime() <= now.getTime()) return { kind: 'started' };
        if (event.seatsAvailable < tickets) {
          return { kind: 'insufficient_seats', seatsAvailable: event.seatsAvailable };
        }
        await tx.event.update({
          where: { id: eventId },
          data: { seatsAvailable: event.seatsAvailable - tickets },
        });
        const booking = await tx.booking.create({
          data: {
            userId,
            eventId,
            tickets,
            unitPriceCents: event.priceCents,
            totalPriceCents: BigInt(event.priceCents) * BigInt(tickets),
            bookedAt: now,
          },
          select: bookingSelect,
        });
        return { kind: 'booked', booking };
      }),
  };
}

const bookingSelect = {
  id: true,
  tickets: true,
  unitPriceCents: true,
  totalPriceCents: true,
  status: true,
  bookedAt: true,
  event: { select: { id: true, code: true, name: true, startsAt: true } },
} as const;
