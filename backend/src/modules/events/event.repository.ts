import { isForeignKeyViolation, isNotFound } from '../../db/errors.js';
import type { PrismaClient } from '../../db/prisma.js';
import type { EventCategory } from '../../generated/prisma/client.js';

export interface EventRecord {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  priceCents: number;
  seatsAvailable: number;
}

export type NewEvent = Omit<EventRecord, 'id'>;

/** Seats are not editable here; they change only through bookings and add-seats. */
export type EventChanges = Omit<NewEvent, 'seatsAvailable'>;

/** Data access for events. Services depend on this interface, not on Prisma. */
export interface EventRepository {
  create(event: NewEvent): Promise<EventRecord>;
  /** Returns null when no event has this id. */
  update(id: string, changes: EventChanges): Promise<EventRecord | null>;
  /** Events starting strictly after `now` that match every given filter, soonest first. */
  listUpcoming(now: Date, filters?: EventFilters): Promise<EventRecord[]>;
  /** Adds seats unless the event has started or the total would pass `maxSeats`. */
  addSeats(id: string, seats: number, now: Date, maxSeats: number): Promise<AddSeatsResult>;
  /** Deletes the event unless it is missing or any booking references it. */
  delete(id: string): Promise<DeleteResult>;
}

export interface EventFilters {
  q?: string;
  venue?: string;
  category?: EventCategory;
  from?: Date;
  to?: Date;
  minPrice?: number;
  maxPrice?: number;
}

/** What happened to an add-seats attempt. Anything but 'added' changed nothing. */
export type AddSeatsResult =
  | { kind: 'added'; event: EventRecord }
  | { kind: 'not_found' }
  | { kind: 'started' }
  | { kind: 'limit_exceeded'; room: number };

export type DeleteResult = 'deleted' | 'not_found' | 'has_bookings';

export function createPrismaEventRepository(prisma: PrismaClient): EventRepository {
  return {
    create: (event) => prisma.event.create({ data: event }),
    async update(id, changes) {
      try {
        return await prisma.event.update({ where: { id }, data: changes });
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
    },

    listUpcoming: (now, filters = {}) =>
      prisma.event.findMany({
        where: {
          startsAt: definedOnly({ gt: now, gte: filters.from, lte: filters.to }),
          priceCents: definedOnly({ gte: filters.minPrice, lte: filters.maxPrice }),
          ...(filters.q && { name: containsText(filters.q) }),
          ...(filters.venue && { venue: containsText(filters.venue) }),
          ...(filters.category && { category: filters.category }),
        },
        // Code breaks ties so events at the same time always come back in the same order.
        orderBy: [{ startsAt: 'asc' }, { code: 'asc' }],
      }),

    addSeats: (id, seats, now, maxSeats) =>
      prisma.$transaction(async (tx): Promise<AddSeatsResult> => {
        // One conditional UPDATE, like booking: the row lock makes a
        // concurrent add-seats re-check the limit against the committed count.
        const { count } = await tx.event.updateMany({
          where: { id, startsAt: { gt: now }, seatsAvailable: { lte: maxSeats - seats } },
          data: { seatsAvailable: { increment: seats } },
        });
        const event = await tx.event.findUnique({ where: { id } });
        if (!event) return { kind: 'not_found' };
        if (count === 1) return { kind: 'added', event };
        if (event.startsAt.getTime() <= now.getTime()) return { kind: 'started' };
        return { kind: 'limit_exceeded', room: maxSeats - event.seatsAvailable };
      }),

    async delete(id) {
      try {
        return await prisma.$transaction(async (tx) => {
          // Lock the event row first (design section 5). A booking that is
          // being inserted holds a key-share lock on this row, so we wait for
          // it to commit or roll back, then count bookings it may have added.
          const locked = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM events WHERE id = ${id}::uuid FOR UPDATE`;
          if (locked.length === 0) return 'not_found';
          if ((await tx.booking.count({ where: { eventId: id } })) > 0) return 'has_bookings';
          await tx.event.delete({ where: { id } });
          return 'deleted';
        });
      } catch (error) {
        // Backstop: the RESTRICT foreign key still refuses the delete if a
        // booking slips in some other way. Report it as a conflict, not a 500.
        if (isForeignKeyViolation(error)) return 'has_bookings';
        throw error;
      }
    },
  };
}

/**
 * Case-insensitive "contains" with LIKE wildcards escaped. Prisma passes the
 * text into ILIKE as-is, so without this a search for "%" or "_" would match
 * any character instead of the character itself.
 */
function containsText(text: string) {
  return { contains: text.replace(/[\\%_]/g, (char) => `\\${char}`), mode: 'insensitive' as const };
}

/** Drops undefined keys, so optional filters are left out of the query entirely. */
function definedOnly<T extends Record<string, unknown>>(filter: T) {
  return Object.fromEntries(Object.entries(filter).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}
