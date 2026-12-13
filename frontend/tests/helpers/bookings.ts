import type { MyBooking } from '../../src/api/bookings';

let next = 1;

/** A booking as GET /api/bookings/me lists it: confirmed and cancellable by default. */
export function makeBooking(overrides: Partial<MyBooking> = {}): MyBooking {
  const n = next++;
  return {
    id: `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    event: {
      id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
      code: `EVT-${n}`,
      name: `Event ${n}`,
      startsAt: '2099-06-15T13:00:00.000Z',
    },
    tickets: 2,
    unitPriceCents: 150_000,
    totalPriceCents: 300_000,
    status: 'confirmed',
    bookedAt: '2099-01-01T12:00:00.000Z',
    cancelledAt: null,
    canCancel: true,
    ...overrides,
  };
}
