import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { isForeignKeyViolation, isNotFound, isUniqueViolation } from '../../../src/db/errors.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { insertBooking, insertEvent } from '../../helpers/events.js';
import { testPrisma } from '../../helpers/prisma.js';

/** Runs a Prisma call that should fail and returns the real error object. */
async function errorFrom(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action();
  } catch (error) {
    return error;
  }
  throw new Error('expected the Prisma call to fail');
}

/**
 * The error classifiers are tested against errors the real Prisma client and
 * pg adapter raise, not hand-built objects, so a Prisma upgrade that changes
 * error codes fails here first.
 */
describe('Prisma error classifiers', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('recognises a foreign key violation when deleting an event that has bookings', async () => {
    const eventId = await insertEvent();
    await insertBooking(eventId);

    const error = await errorFrom(() => testPrisma.event.delete({ where: { id: eventId } }));

    expect(isForeignKeyViolation(error)).toBe(true);
    expect(isUniqueViolation(error)).toBe(false);
    expect(isNotFound(error)).toBe(false);
  });

  it('does not mistake other errors for a foreign key violation', async () => {
    const notFound = await errorFrom(() =>
      testPrisma.event.delete({ where: { id: '00000000-0000-4000-8000-000000000000' } }),
    );

    expect(isNotFound(notFound)).toBe(true);
    expect(isForeignKeyViolation(notFound)).toBe(false);
    expect(isForeignKeyViolation(new Error('boom'))).toBe(false);
  });
});
