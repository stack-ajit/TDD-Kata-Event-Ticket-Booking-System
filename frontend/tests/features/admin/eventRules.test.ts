import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../src/api/client';
import {
  checkEventForm,
  eventToForm,
  isoToLocalInput,
  localToIso,
  serverFieldErrors,
  type EventFormValues,
} from '../../../src/features/admin/eventRules';
import { makeEvent } from '../../helpers/events';

// Tests run in India time (UTC+05:30), set in vite.config.ts.
const NOW = new Date('2099-01-01T12:00:00.000Z');

const valid: EventFormValues = {
  code: ' rock-2099 ',
  name: '  Rock Night ',
  venue: 'NSCI Dome',
  category: 'concert',
  startsAt: '2099-06-15T18:30',
  price: '1,500.50',
  seats: '120',
};

const check = (changes: Partial<EventFormValues>, mode: 'create' | 'edit' = 'create') =>
  checkEventForm({ ...valid, ...changes }, mode, NOW);

describe('local time and ISO', () => {
  it('sends the local time typed by the admin as ISO with the India offset', () => {
    expect(localToIso('2099-06-15T18:30')).toBe('2099-06-15T18:30:00+05:30');
    expect(localToIso('2099-01-05T00:05')).toBe('2099-01-05T00:05:00+05:30');
  });

  it('shows a stored time in the local date-time box', () => {
    expect(isoToLocalInput('2099-06-15T13:00:00.000Z')).toBe('2099-06-15T18:30');
    expect(isoToLocalInput('2099-06-14T18:30:00.000Z')).toBe('2099-06-15T00:00');
  });

  it('fills the edit form from an event: rupees, local time, seats as text', () => {
    const event = makeEvent({
      code: 'ROCK-2099',
      name: 'Rock Night',
      venue: 'NSCI Dome',
      category: 'sports',
      startsAt: '2099-06-15T13:00:00.000Z',
      priceCents: 150_050,
      seatsAvailable: 118,
    });
    expect(eventToForm(event)).toEqual({
      code: 'ROCK-2099',
      name: 'Rock Night',
      venue: 'NSCI Dome',
      category: 'sports',
      startsAt: '2099-06-15T18:30',
      price: '1500.5',
      seats: '118',
    });
  });
});

describe('checking the event form', () => {
  it('builds the create body: trimmed, code in capitals, paise, ISO with offset, seats', () => {
    expect(check({})).toEqual({
      errors: {},
      payload: {
        code: 'ROCK-2099',
        name: 'Rock Night',
        venue: 'NSCI Dome',
        category: 'concert',
        startsAt: '2099-06-15T18:30:00+05:30',
        priceCents: 150_050,
        seatsAvailable: 120,
      },
    });
  });

  it('leaves seats out of the edit body (seats change only through Add seats)', () => {
    const { payload } = check({ seats: 'ignored' }, 'edit');
    expect(payload).not.toHaveProperty('seatsAvailable');
    expect(payload?.priceCents).toBe(150_050);
  });

  it('reports every empty field', () => {
    const empty = {
      code: '',
      name: ' ',
      venue: '',
      category: '',
      startsAt: '',
      price: '',
      seats: '',
    };
    expect(check(empty)).toEqual({
      payload: null,
      errors: {
        code: 'Code is required.',
        name: 'Name is required.',
        venue: 'Venue is required.',
        category: 'Choose a category.',
        startsAt: 'Start date and time are required.',
        price: 'Price is required.',
        seats: 'Seats are required.',
      },
    });
  });

  it.each([
    ['AB', 'too short'],
    ['A'.repeat(33), 'too long'],
    ['ROCK 2099', 'a space'],
    ['ROCK_2099', 'an underscore'],
  ])('rejects the code %j (%s) with the API rule', (code) => {
    expect(check({ code }).errors.code).toBe(
      'Code must be 3 to 32 characters: letters, digits and hyphens.',
    );
  });

  it('allows 150 characters of name and venue, not 151', () => {
    expect(check({ name: 'n'.repeat(150), venue: 'v'.repeat(150) }).errors).toEqual({});
    expect(check({ name: 'n'.repeat(151), venue: 'v'.repeat(151) }).errors).toEqual({
      name: 'Name must be at most 150 characters.',
      venue: 'Venue must be at most 150 characters.',
    });
  });

  it('rejects a category that is not on the list', () => {
    expect(check({ category: 'opera' }).errors.category).toBe('Choose a category.');
  });

  it('requires a start time in the future', () => {
    expect(check({ startsAt: '2099-01-01T17:30' }).errors.startsAt).toBe(
      'Start time must be in the future.',
    );
    expect(check({ startsAt: '2099-01-01T17:31' }).errors.startsAt).toBeUndefined();
    expect(check({ startsAt: 'tomorrow' }).errors.startsAt).toBe('Enter a valid date and time.');
  });

  it('accepts prices from ₹0 to ₹1,00,000 and refuses anything else', () => {
    expect(check({ price: '0' }).payload?.priceCents).toBe(0);
    expect(check({ price: '1,00,000' }).payload?.priceCents).toBe(10_000_000);
    expect(check({ price: '100000.01' }).errors.price).toBe('Price must be at most ₹1,00,000.00.');
    expect(check({ price: '12.345' }).errors.price).toBe(
      'Enter a price in rupees, like 1500 or 1500.50.',
    );
    expect(check({ price: '-5' }).errors.price).toBe(
      'Enter a price in rupees, like 1500 or 1500.50.',
    );
  });

  it('accepts 0 to 1,00,000 seats as a whole number', () => {
    expect(check({ seats: '0' }).payload?.seatsAvailable).toBe(0);
    expect(check({ seats: '100000' }).payload?.seatsAvailable).toBe(100_000);
    expect(check({ seats: '100001' }).errors.seats).toBe('Seats must be at most 1,00,000.');
    expect(check({ seats: '2.5' }).errors.seats).toBe('Seats must be a whole number.');
    expect(check({ seats: '-1' }).errors.seats).toBe('Seats must be a whole number.');
  });
});

describe('server errors on the form', () => {
  it('puts a taken code under Code', () => {
    const error = new ApiError(
      409,
      'EVENT_CODE_TAKEN',
      'Another event already uses this code.',
      [],
    );
    expect(serverFieldErrors(error)).toEqual({ code: 'Another event already uses this code.' });
  });

  it('maps the API field names in validation details to the form boxes', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Some fields are invalid.', [
      { field: 'startsAt', message: 'Start time must be in the future.' },
      { field: 'priceCents', message: 'Price must be at most 10000000 cents.' },
      { field: 'seatsAvailable', message: 'Seats must be at most 100000.' },
      { field: 'name', message: 'Name is required.' },
    ]);
    expect(serverFieldErrors(error)).toEqual({
      startsAt: 'Start time must be in the future.',
      price: 'Price must be at most 10000000 cents.',
      seats: 'Seats must be at most 100000.',
      name: 'Name is required.',
    });
  });

  it('returns nothing for errors that belong to no field', () => {
    const error = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong.', []);
    expect(serverFieldErrors(error)).toEqual({});
  });
});
