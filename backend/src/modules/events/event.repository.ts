import { isNotFound } from '../../db/errors.js';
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
}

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
  };
}
