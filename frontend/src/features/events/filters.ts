import { EVENT_CATEGORIES, type EventCategory } from '../../api/events';
import { dayToIso, isoToDay, paiseToRupeesInput, rupeesToPaise } from '../../lib/format';

/** What the filter boxes hold, and what the page URL stores (rupees and days). */
export interface FilterValues {
  q: string;
  venue: string;
  category: string;
  from: string;
  to: string;
  min: string;
  max: string;
}

export type FilterErrors = Partial<Record<keyof FilterValues, string>>;

export const FILTER_KEYS = ['q', 'venue', 'category', 'from', 'to', 'min', 'max'] as const;

export const EMPTY_FILTERS: FilterValues = {
  q: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  min: '',
  max: '',
};

/** Labels the form uses, also used to name fields in server errors. */
export const API_FIELD_LABELS: Record<string, string> = {
  q: 'Name',
  venue: 'Venue',
  category: 'Category',
  from: 'From date',
  to: 'To date',
  minPrice: 'Min price',
  maxPrice: 'Max price',
};

export const AMOUNT_ERROR = 'Enter an amount in rupees, like 1500 or 1500.50.';
export const PRICE_RANGE_ERROR = 'Max price must be at least the min price.';
export const DATE_ERROR = 'Enter a valid date.';
export const DATE_RANGE_ERROR = 'To date must be on or after the from date.';
export const CATEGORY_ERROR = 'Choose a category from the list.';

export function readFilters(params: URLSearchParams): FilterValues {
  const values = { ...EMPTY_FILTERS };
  for (const key of FILTER_KEYS) values[key] = params.get(key) ?? '';
  return values;
}

/** True for a real calendar day such as "2099-06-15" (not "2099-02-30"). */
function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00`);
  return !Number.isNaN(date.getTime()) && isoToDay(date.toISOString()) === text;
}

function isCategory(text: string): text is EventCategory {
  return (EVENT_CATEGORIES as readonly string[]).includes(text);
}

export interface CheckedFilters {
  errors: FilterErrors;
  /** The query string for GET /api/events/search, or "" when no filter is set. */
  apiQuery: string;
  /** The query string for the page URL, with values tidied (trimmed, "1,500" -> "1500"). */
  urlQuery: string;
}

/**
 * Checks the filters the way the API would, so a mistake is shown next to
 * its box instead of costing a request, and builds both query strings.
 */
export function checkFilters(values: FilterValues): CheckedFilters {
  const errors: FilterErrors = {};
  const api = new URLSearchParams();
  const url = new URLSearchParams();
  const put = (urlKey: keyof FilterValues, urlValue: string, apiKey: string, apiValue: string) => {
    url.set(urlKey, urlValue);
    api.set(apiKey, apiValue);
  };

  const q = values.q.trim();
  const venue = values.venue.trim();
  if (q) put('q', q, 'q', q);
  if (venue) put('venue', venue, 'venue', venue);

  const category = values.category.trim();
  if (category && !isCategory(category)) errors.category = CATEGORY_ERROR;
  else if (category) put('category', category, 'category', category);

  const from = values.from.trim();
  const to = values.to.trim();
  if (from && !isDay(from)) errors.from = DATE_ERROR;
  if (to && !isDay(to)) errors.to = DATE_ERROR;
  if (from && to && !errors.from && !errors.to && to < from) errors.to = DATE_RANGE_ERROR;
  if (from && !errors.from) put('from', from, 'from', dayToIso(from, 'start'));
  if (to && !errors.to) put('to', to, 'to', dayToIso(to, 'end'));

  const min = rupeesToPaise(values.min);
  const max = rupeesToPaise(values.max);
  if (min === null) errors.min = AMOUNT_ERROR;
  if (max === null) errors.max = AMOUNT_ERROR;
  if (typeof min === 'number' && typeof max === 'number' && max < min)
    errors.max = PRICE_RANGE_ERROR;
  if (typeof min === 'number') put('min', paiseToRupeesInput(min), 'minPrice', String(min));
  if (typeof max === 'number' && !errors.max)
    put('max', paiseToRupeesInput(max), 'maxPrice', String(max));

  return { errors, apiQuery: api.toString(), urlQuery: url.toString() };
}

export function hasErrors(errors: FilterErrors): boolean {
  return Object.keys(errors).length > 0;
}
