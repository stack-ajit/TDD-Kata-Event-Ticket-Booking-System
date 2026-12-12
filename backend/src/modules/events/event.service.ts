import { isUniqueViolation } from '../../db/errors.js';
import { AppError } from '../../errors/app-error.js';
import type { CreateEventInput, UpdateEventInput } from './event.schemas.js';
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
  update(id: string, input: UpdateEventInput): Promise<EventResponse>;
  delete(id: string): Promise<void>;
}

export function createEventService({ events }: { events: EventRepository }): EventService {
  return {
    async create(input) {
      try {
        return toEventResponse(await events.create(input));
      } catch (error) {
        // Caught from the unique index, so two concurrent creates cannot both win.
        if (isUniqueViolation(error)) throw eventCodeTaken();
        throw error;
      }
    },

    async update(id, { seatsAvailable: _never, ...changes }) {
      let updated;
      try {
        updated = await events.update(id, changes);
      } catch (error) {
        if (isUniqueViolation(error)) throw eventCodeTaken();
        throw error;
      }
      if (!updated) throw eventNotFound();
      return toEventResponse(updated);
    },

    async delete(id) {
      const result = await events.delete(id);
      if (result === 'not_found') throw eventNotFound();
      if (result === 'has_bookings') {
        throw new AppError(
          409,
          'EVENT_HAS_BOOKINGS',
          'This event has bookings and cannot be deleted.',
        );
      }
    },
  };
}

function eventCodeTaken(): AppError {
  return new AppError(409, 'EVENT_CODE_TAKEN', 'Another event already uses this code.');
}

function eventNotFound(): AppError {
  return new AppError(404, 'NOT_FOUND', 'Event not found.');
}
