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

/** Treats a missing or blank query value as "no filter" (the search form sends empty boxes). */
function optionalFilter<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema.optional(),
  );
}

/** Query of GET /api/events/search. Every filter is optional; together they AND. */
export const searchEventsQuerySchema = z.object({
  q: optionalFilter(z.string().trim()),
  venue: optionalFilter(z.string().trim()),
  category: optionalFilter(category),
  from: optionalFilter(z.iso.datetime({ offset: true }).transform((value) => new Date(value))),
  to: optionalFilter(z.iso.datetime({ offset: true }).transform((value) => new Date(value))),
  minPrice: optionalFilter(z.coerce.number().int()),
  maxPrice: optionalFilter(z.coerce.number().int()),
});

export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
