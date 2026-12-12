import { isUniqueViolation } from '../../db/errors.js';
import { AppError } from '../../errors/app-error.js';
import { EVENT_LIMITS, type CreateEventInput, type UpdateEventInput } from './event.schemas.js';
import type { EventFilters, EventRecord, EventRepository } from './event.repository.js';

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

/** Maps a stored event to the API shape; `now` decides hasStarted. */
export function toEventResponse(event: EventRecord, now: Date): EventResponse {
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
  addSeats(id: string, seats: number): Promise<EventResponse>;
  /** Upcoming events matching every filter given (none: all upcoming). */
  listUpcoming(filters?: EventFilters): Promise<EventResponse[]>;
}

export interface EventServiceDependencies {
  events: EventRepository;
  clock?: () => Date;
}

export function createEventService({
  events,
  clock = () => new Date(),
}: EventServiceDependencies): EventService {
  return {
    async listUpcoming(filters = {}) {
      const now = clock();
      return (await events.listUpcoming(now, filters)).map((event) => toEventResponse(event, now));
    },

    async create(input) {
      return toEventResponse(await withUniqueCode(() => events.create(input)), clock());
    },

    async update(id, { seatsAvailable: _never, ...changes }) {
      const updated = await withUniqueCode(() => events.update(id, changes));
      if (!updated) throw eventNotFound();
      return toEventResponse(updated, clock());
    },

    async addSeats(id, seats) {
      const now = clock();
      const result = await events.addSeats(id, seats, now, EVENT_LIMITS.maxSeats);
      switch (result.kind) {
        case 'added':
          return toEventResponse(result.event, now);
        case 'not_found':
          throw eventNotFound();
        case 'started':
          throw eventStarted();
        case 'limit_exceeded':
          throw new AppError(409, 'SEAT_LIMIT_EXCEEDED', seatLimitMessage(result.room));
      }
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

/**
 * Runs a write and turns a unique-index violation into 409 EVENT_CODE_TAKEN.
 * The database decides, not a prior lookup, so two concurrent writes with
 * the same code cannot both succeed.
 */
async function withUniqueCode<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(409, 'EVENT_CODE_TAKEN', 'Another event already uses this code.');
    }
    throw error;
  }
}

/** 409 for booking, cancelling or adding seats once the event has started. */
export function eventStarted(): AppError {
  return new AppError(409, 'EVENT_STARTED', 'This event has already started.');
}

/** 404 for an event id that does not exist; shared with the bookings module. */
export function eventNotFound(): AppError {
  return new AppError(404, 'NOT_FOUND', 'Event not found.');
}

function seatLimitMessage(room: number): string {
  const limit = EVENT_LIMITS.maxSeats.toLocaleString('en-US');
  if (room <= 0) return `This event already has the maximum of ${limit} seats.`;
  const seats = room === 1 ? '1 more seat' : `${room} more seats`;
  return `Only ${seats} can be added; the limit is ${limit}.`;
}
