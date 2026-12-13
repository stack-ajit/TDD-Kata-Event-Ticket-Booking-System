import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOOKING_STATUSES } from '../../src/api/bookings';
import { EVENT_CATEGORIES } from '../../src/api/events';

/**
 * The frontend's copies of the API's fixed value lists must match the
 * backend's OpenAPI spec, so a test fixture can't drift from the real API
 * (Phase 11 shipped "CONFIRMED" in fixtures while the API sends "confirmed").
 */
// Vitest runs from frontend/, the folder next to backend/.
const spec = readFileSync(resolve(process.cwd(), '../backend/openapi.yaml'), 'utf8').replace(
  /\r\n/g,
  '\n',
); // Windows checkouts may use CRLF.

function enumOf(schema: string): string[] {
  const match = new RegExp(`\\n    ${schema}:\\n(?:      .*\\n)*?      enum: \\[([^\\]]*)\\]`).exec(
    spec,
  );
  if (!match?.[1]) throw new Error(`No enum found for ${schema} in openapi.yaml`);
  return match[1].split(',').map((value) => value.trim());
}

describe('API contract', () => {
  it('uses the booking statuses the API sends', () => {
    expect([...BOOKING_STATUSES]).toEqual(enumOf('BookingStatus'));
  });

  it('uses the event categories the API accepts', () => {
    expect([...EVENT_CATEGORIES]).toEqual(enumOf('EventCategory'));
  });
});
