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

/** Data access for events. Services depend on this interface, not on Prisma. */
export interface EventRepository {
  create(event: NewEvent): Promise<EventRecord>;
}

export function createPrismaEventRepository(prisma: PrismaClient): EventRepository {
  return {
    create: (event) => prisma.event.create({ data: event }),
  };
}
