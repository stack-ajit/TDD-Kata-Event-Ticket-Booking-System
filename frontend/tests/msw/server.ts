import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

const API = 'http://api.test';

/**
 * Harmless answers for the reads that pages make on load, so a test about
 * something else (a guard, the layout) need not set them up. Tests replace
 * them with server.use(); anything else unhandled still fails the test.
 */
export const defaultHandlers = [
  http.get(`${API}/api/events`, () => HttpResponse.json({ data: [] })),
  http.get(`${API}/api/events/search`, () => HttpResponse.json({ data: [] })),
  http.get(`${API}/api/bookings/me`, () => HttpResponse.json({ data: [] })),
];

/** Fake API for tests. Each test adds the handlers it needs with server.use(). */
export const server = setupServer(...defaultHandlers);
