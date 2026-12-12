import type { CreateEventInput } from './event.schemas.js';
import type { EventRecord, EventRepository } from './event.repository.js';

/** The event as the API returns it. */
export interface EventResponse {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  priceCents: number;
  seatsAvailable: number;
  isSoldOut: boolean;
  hasStarted: boolean;
}

export function toEventResponse(event: EventRecord, now: Date = new Date()): EventResponse {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt.toISOString(),
    priceCents: event.priceCents,
    seatsAvailable: event.seatsAvailable,
    isSoldOut: event.seatsAvailable === 0,
    hasStarted: event.startsAt.getTime() <= now.getTime(),
  };
}

export interface EventService {
  create(input: CreateEventInput): Promise<EventResponse>;
}

export function createEventService({ events }: { events: EventRepository }): EventService {
  return {
    async create(input) {
      return toEventResponse(await events.create(input));
    },
  };
}
