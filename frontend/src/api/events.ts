export const EVENT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'other'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** An event as the API returns it. Money is in paise. */
export interface EventItem {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  priceCents: number;
  seatsAvailable: number;
  isSoldOut: boolean;
  hasStarted: boolean;
}

/** Query-cache keys for events, so a booking can refresh every event list. */
export const eventKeys = {
  all: ['events'] as const,
  list: (search: string) => ['events', 'list', search] as const,
};
