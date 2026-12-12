import { z } from 'zod';

export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'other'] as const;

/** Body of POST /api/events. */
export const createEventSchema = z.object({
  code: z.string().trim().toUpperCase(),
  name: z.string().trim(),
  venue: z.string().trim(),
  category: z.enum(EVENT_CATEGORIES),
  startsAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
  priceCents: z.number().int(),
  seatsAvailable: z.number().int(),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
