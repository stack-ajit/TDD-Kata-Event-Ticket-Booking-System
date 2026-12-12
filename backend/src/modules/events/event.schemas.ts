import { z } from 'zod';

/** Matches the event_category enum in the database. */
export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'other'] as const;

/** The same limits as the events table CHECK constraints. */
export const EVENT_LIMITS = {
  maxTextLength: 150,
  maxPriceCents: 10_000_000,
  maxSeats: 100_000,
} as const;

const code = z
  .string({ error: 'Code is required.' })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{3,32}$/, {
    error: 'Code must be 3 to 32 characters: letters, digits and hyphens.',
  });

function text(label: string) {
  return z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, { error: `${label} is required.` })
    .max(EVENT_LIMITS.maxTextLength, {
      error: `${label} must be at most ${EVENT_LIMITS.maxTextLength} characters.`,
    });
}

const category = z.enum(EVENT_CATEGORIES, {
  error: `Category must be one of: ${EVENT_CATEGORIES.join(', ')}.`,
});

/** An ISO 8601 date-time with a time zone, strictly in the future. */
const startsAt = z.iso
  .datetime({ offset: true, error: 'Start time must be an ISO 8601 date-time.' })
  .transform((value) => new Date(value))
  .refine((date) => date.getTime() > Date.now(), { error: 'Start time must be in the future.' });

const priceCents = z
  .number({ error: 'Price must be a whole number of cents.' })
  .int({ error: 'Price must be a whole number of cents.' })
  .min(0, { error: 'Price cannot be negative.' })
  .max(EVENT_LIMITS.maxPriceCents, {
    error: `Price must be at most ${EVENT_LIMITS.maxPriceCents} cents.`,
  });

const seatsAvailable = z
  .number({ error: 'Seats must be a whole number.' })
  .int({ error: 'Seats must be a whole number.' })
  .min(0, { error: 'Seats cannot be negative.' })
  .max(EVENT_LIMITS.maxSeats, { error: `Seats must be at most ${EVENT_LIMITS.maxSeats}.` });

/** Body of POST /api/events. Unknown fields are rejected, not ignored. */
export const createEventSchema = z.strictObject({
  code,
  name: text('Name'),
  venue: text('Venue'),
  category,
  startsAt,
  priceCents,
  seatsAvailable,
});

export type CreateEventInput = z.infer<typeof createEventSchema>;

/**
 * Fields an admin may change with PUT: everything except seats (Q4). Seats
 * change only through bookings, cancellations and add-seats, so a seats
 * field here is refused with a message that says where to go instead.
 */
export const updateEventSchema = createEventSchema.omit({ seatsAvailable: true }).extend({
  seatsAvailable: z
    .never({ error: 'Seats cannot be changed here. Use POST /api/events/:id/add-seats.' })
    .optional(),
});

export type UpdateEventInput = z.infer<typeof updateEventSchema>;

/** Route parameter :id must be a UUID; anything else is a 400, not a 404. */
export const eventIdParamsSchema = z.object({
  id: z.uuid({ error: 'Event id must be a UUID.' }),
});

/**
 * A count of seats or tickets: a real JSON integer from 1 to the seat limit.
 * "2", 2.5, 0, negatives and null are all rejected. Shared by add-seats and
 * booking so both apply exactly the same rules.
 */
export function seatCount(label: string) {
  return z
    .number({ error: `${label} must be a whole number.` })
    .int({ error: `${label} must be a whole number.` })
    .min(1, { error: `${label} must be at least 1.` })
    .max(EVENT_LIMITS.maxSeats, { error: `${label} must be at most ${EVENT_LIMITS.maxSeats}.` });
}

/** POST /api/events/:id/add-seats body. */
export const addSeatsSchema = z.strictObject({ seats: seatCount('Seats') });

/** Treats a missing or blank query value as "no filter" (the search form sends empty boxes). */
function optionalFilter<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema.optional(),
  );
}

const isoDateTimeFilter = (label: string) =>
  z.iso
    .datetime({ offset: true, error: `${label} must be an ISO 8601 date-time.` })
    .transform((value) => new Date(value));

/** Whole cents as written in a URL: digits only, so "-1", "1.5" and "1e3" are refused. */
const priceFilter = (label: string) =>
  z
    .string({ error: `${label} must be a whole number of cents.` })
    .regex(/^\d+$/, { error: `${label} must be a whole number of cents, 0 or more.` })
    .transform(Number)
    .refine((cents) => cents <= EVENT_LIMITS.maxPriceCents, {
      error: `${label} must be at most ${EVENT_LIMITS.maxPriceCents} cents.`,
    });

const textFilter = (label: string) =>
  z
    .string({ error: `${label} must be given once, as text.` })
    .trim()
    .max(EVENT_LIMITS.maxTextLength, {
      error: `${label} must be at most ${EVENT_LIMITS.maxTextLength} characters.`,
    });

/**
 * Query of GET /api/events/search. Every filter is optional and they combine
 * with AND. Unknown parameters (such as page or sort) are rejected, and both
 * ranges must run forwards.
 */
export const searchEventsQuerySchema = z
  .strictObject({
    q: optionalFilter(textFilter('q')),
    venue: optionalFilter(textFilter('venue')),
    category: optionalFilter(category),
    from: optionalFilter(isoDateTimeFilter('from')),
    to: optionalFilter(isoDateTimeFilter('to')),
    minPrice: optionalFilter(priceFilter('minPrice')),
    maxPrice: optionalFilter(priceFilter('maxPrice')),
  })
  .superRefine((query, ctx) => {
    if (query.from && query.to && query.from > query.to) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'to must not be before from.' });
    }
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxPrice'],
        message: 'maxPrice must not be below minPrice.',
      });
    }
  });

export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
