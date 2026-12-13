import type { EventItem } from '../../src/api/events';

let next = 1;

/** An upcoming event as GET /api/events returns it. */
export function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  const n = next++;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    code: `EVT-${n}`,
    name: `Event ${n}`,
    venue: 'NSCI Dome',
    category: 'concert',
    startsAt: '2099-06-15T13:00:00.000Z',
    priceCents: 150_000,
    seatsAvailable: 120,
    isSoldOut: false,
    hasStarted: false,
    ...overrides,
  };
}
