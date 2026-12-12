import type { PrismaClient } from '../../db/prisma.js';

export interface BookingRecord {
  id: string;
  tickets: number;
  unitPriceCents: number;
  totalPriceCents: bigint;
  status: 'confirmed' | 'cancelled';
  bookedAt: Date;
  cancelledAt: Date | null;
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

export interface CancelRequest {
  bookingId: string;
  userId: string;
  now: Date;
}

/** What happened to a cancel attempt. Anything but 'cancelled' changed nothing. */
export type CancelResult =
  | { kind: 'cancelled'; booking: BookingRecord }
  | { kind: 'not_found' }
  | { kind: 'not_owner' }
  | { kind: 'already_cancelled' }
  | { kind: 'started' };

/** Data access for bookings. Services depend on this interface, not on Prisma. */
export interface BookingRepository {
  book(booking: NewBooking): Promise<BookResult>;
  /** Every booking the user made, newest first. */
  listForUser(userId: string): Promise<BookingRecord[]>;
  cancel(request: CancelRequest): Promise<CancelResult>;
}

export function createPrismaBookingRepository(prisma: PrismaClient): BookingRepository {
  return {
    book: ({ userId, eventId, tickets, now }) =>
      prisma.$transaction(async (tx): Promise<BookResult> => {
        // One conditional UPDATE takes the seats. Postgres locks the row, so a
        // concurrent booking waits, then re-checks the WHERE against the
        // committed seat count: two requests can never take the same seat.
        const { count } = await tx.event.updateMany({
          where: { id: eventId, startsAt: { gt: now }, seatsAvailable: { gte: tickets } },
          data: { seatsAvailable: { decrement: tickets } },
        });

        // No row changed: work out why. Nothing was written, so nothing to undo.
        if (count === 0) {
          const event = await tx.event.findUnique({
            where: { id: eventId },
            select: { startsAt: true, seatsAvailable: true },
          });
          if (!event) return { kind: 'not_found' };
          if (event.startsAt.getTime() <= now.getTime()) return { kind: 'started' };
          return { kind: 'insufficient_seats', seatsAvailable: event.seatsAvailable };
        }

        // This transaction now holds the row lock, so the price cannot change
        // before the booking commits with it.
        const { priceCents } = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: { priceCents: true },
        });
        const booking = await tx.booking.create({
          data: {
            userId,
            eventId,
            tickets,
            unitPriceCents: priceCents,
            totalPriceCents: BigInt(priceCents) * BigInt(tickets),
            bookedAt: now,
          },
          select: bookingSelect,
        });
        return { kind: 'booked', booking };
      }),

    cancel: ({ bookingId, userId, now }) =>
      prisma.$transaction(async (tx): Promise<CancelResult> => {
        const found = await tx.booking.findUnique({
          where: { id: bookingId },
          select: { userId: true, status: true, tickets: true, event: true },
        });
        if (!found) return { kind: 'not_found' };
        if (found.userId !== userId) return { kind: 'not_owner' };
        if (found.status === 'cancelled') return { kind: 'already_cancelled' };
        if (found.event.startsAt.getTime() <= now.getTime()) return { kind: 'started' };

        const booking = await tx.booking.update({
          where: { id: bookingId },
          data: { status: 'cancelled', cancelledAt: now },
          select: bookingSelect,
        });
        await tx.event.update({
          where: { id: found.event.id },
          data: { seatsAvailable: found.event.seatsAvailable + found.tickets },
        });
        return { kind: 'cancelled', booking };
      }),

    listForUser: (userId) =>
      prisma.booking.findMany({
        where: { userId },
        // id breaks ties so bookings made in the same millisecond keep a stable order.
        orderBy: [{ bookedAt: 'desc' }, { id: 'desc' }],
        select: bookingSelect,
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
  cancelledAt: true,
  event: { select: { id: true, code: true, name: true, startsAt: true } },
} as const;
