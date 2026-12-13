import type { ApiError } from '../../api/client';
import { EVENT_CATEGORIES, type EventItem } from '../../api/events';
import { formatRupees, paiseToRupeesInput, rupeesToPaise } from '../../lib/format';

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

/** The same limits as the API (backend EVENT_LIMITS and the code pattern). */
export const EVENT_FORM_LIMITS = {
  maxTextLength: 150,
  maxPriceCents: 10_000_000,
  maxSeats: 100_000,
} as const;

const CODE_PATTERN = /^[A-Z0-9-]{3,32}$/;
const LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export const EMPTY_EVENT_FORM: EventFormValues = {
  code: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  price: '',
  seats: '',
};

const pad = (n: number) => String(Math.abs(n)).padStart(2, '0');

/** A date-time box value ("2099-06-15T18:30", the viewer's time) as ISO with its offset. */
export function localToIso(local: string): string {
  const date = new Date(`${local}:00`);
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  return `${local}:00${sign}${pad(Math.trunc(offset / 60))}:${pad(offset % 60)}`;
}

/** An ISO time as the viewer's local "YYYY-MM-DDTHH:mm" for a date-time box. */
export function isoToLocalInput(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function eventToForm(event: EventItem): EventFormValues {
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: isoToLocalInput(event.startsAt),
    price: paiseToRupeesInput(event.priceCents),
    seats: String(event.seatsAvailable),
  };
}

function checkText(label: string, value: string): string | undefined {
  if (value === '') return `${label} is required.`;
  if (value.length > EVENT_FORM_LIMITS.maxTextLength)
    return `${label} must be at most ${EVENT_FORM_LIMITS.maxTextLength} characters.`;
  return undefined;
}

/**
 * Checks the form with the API's own rules, so mistakes show beside their
 * boxes before anything is sent, and builds the request body.
 */
export function checkEventForm(
  values: EventFormValues,
  mode: EventFormMode,
  now: Date,
): { errors: EventFormErrors; payload: EventPayload | null } {
  const errors: EventFormErrors = {};
  const code = values.code.trim().toUpperCase();
  const name = values.name.trim();
  const venue = values.venue.trim();
  const category = values.category.trim();
  const startsAt = values.startsAt.trim();

  if (code === '') errors.code = 'Code is required.';
  else if (!CODE_PATTERN.test(code))
    errors.code = 'Code must be 3 to 32 characters: letters, digits and hyphens.';

  const nameError = checkText('Name', name);
  if (nameError) errors.name = nameError;
  const venueError = checkText('Venue', venue);
  if (venueError) errors.venue = venueError;

  if (!(EVENT_CATEGORIES as readonly string[]).includes(category))
    errors.category = 'Choose a category.';

  if (startsAt === '') errors.startsAt = 'Start date and time are required.';
  else if (!LOCAL_PATTERN.test(startsAt) || Number.isNaN(new Date(startsAt).getTime()))
    errors.startsAt = 'Enter a valid date and time.';
  else if (new Date(startsAt).getTime() <= now.getTime())
    errors.startsAt = 'Start time must be in the future.';

  const priceCents = rupeesToPaise(values.price);
  if (priceCents === undefined) errors.price = 'Price is required.';
  else if (priceCents === null) errors.price = 'Enter a price in rupees, like 1500 or 1500.50.';
  else if (priceCents > EVENT_FORM_LIMITS.maxPriceCents)
    errors.price = `Price must be at most ${formatRupees(EVENT_FORM_LIMITS.maxPriceCents)}.`;

  let seats: number | undefined;
  if (mode === 'create') {
    const text = values.seats.trim();
    if (text === '') errors.seats = 'Seats are required.';
    else if (!/^\d+$/.test(text)) errors.seats = 'Seats must be a whole number.';
    else if (Number(text) > EVENT_FORM_LIMITS.maxSeats)
      errors.seats = `Seats must be at most ${EVENT_FORM_LIMITS.maxSeats.toLocaleString('en-IN')}.`;
    else seats = Number(text);
  }

  if (Object.keys(errors).length > 0 || typeof priceCents !== 'number')
    return { errors, payload: null };

  const payload: EventPayload = {
    code,
    name,
    venue,
    category,
    startsAt: localToIso(startsAt),
    priceCents,
  };
  if (seats !== undefined) payload.seatsAvailable = seats;
  return { errors, payload };
}

/** API field names in error details, mapped to the form's boxes. */
const FIELD_FOR: Record<string, keyof EventFormValues> = {
  code: 'code',
  name: 'name',
  venue: 'venue',
  category: 'category',
  startsAt: 'startsAt',
  priceCents: 'price',
  seatsAvailable: 'seats',
};

/** Server errors that belong beside a box; anything else is shown in an alert. */
export function serverFieldErrors(error: ApiError): EventFormErrors {
  if (error.code === 'EVENT_CODE_TAKEN') return { code: error.message };
  const errors: EventFormErrors = {};
  for (const detail of error.details) {
    const field = FIELD_FOR[detail.field];
    if (field && !errors[field]) errors[field] = detail.message;
  }
  return errors;
}
