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

/** Data access for bookings. Services depend on this interface, not on Prisma. */
export interface BookingRepository {
  /** Returns null when no event has this id. */
  book(booking: NewBooking): Promise<BookingRecord | null>;
}

export function createPrismaBookingRepository(prisma: PrismaClient): BookingRepository {
  return {
    book: ({ userId, eventId, tickets, now }) =>
      prisma.$transaction(async (tx) => {
        const event = await tx.event.findUnique({ where: { id: eventId } });
        if (!event) return null;
        await tx.event.update({
          where: { id: eventId },
          data: { seatsAvailable: event.seatsAvailable - tickets },
        });
        return tx.booking.create({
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
