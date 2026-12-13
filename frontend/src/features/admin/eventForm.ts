import type { ApiError } from '../../api/client';
import type { EventItem } from '../../api/events';

/** What the create and edit forms hold: text as typed, price in rupees, local time. */
export interface EventFormValues {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  price: string;
  seats: string;
}

export type EventFormErrors = Partial<Record<keyof EventFormValues, string>>;

/** The body for POST /api/events (with seats) or PUT /api/events/:id (without). */
export interface EventPayload {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  priceCents: number;
  seatsAvailable?: number;
}

export type EventFormMode = 'create' | 'edit';

export function localToIso(_local: string): string {
  throw new Error('Not implemented');
}

export function isoToLocalInput(_iso: string): string {
  throw new Error('Not implemented');
}

export function eventToForm(_event: EventItem): EventFormValues {
  throw new Error('Not implemented');
}

export function checkEventForm(
  _values: EventFormValues,
  _mode: EventFormMode,
  _now: Date,
): { errors: EventFormErrors; payload: EventPayload | null } {
  throw new Error('Not implemented');
}

export function serverFieldErrors(_error: ApiError): EventFormErrors {
  throw new Error('Not implemented');
}
