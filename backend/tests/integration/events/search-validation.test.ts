import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { userToken } from '../../helpers/auth.js';
import { testPool } from '../../helpers/db.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp({ clock: () => new Date('2099-01-01T12:00:00.000Z') });
let token: string;

function search(query: string) {
  return request(app).get(`/api/events/search?${query}`).set('Authorization', `Bearer ${token}`);
}

async function expectInvalid(query: string, field: string) {
  const response = await search(query);
  expect(response.status).toBe(400);
  expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR' });
  expect(response.body.error.details).toEqual(
    expect.arrayContaining([{ field, message: expect.any(String) }]),
  );
}

describe('GET /api/events/search validation', () => {
  beforeAll(async () => {
    token = await userToken();
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it.each([
    ['from', 'yesterday'],
    ['from', '2099-13-01T00:00:00Z'],
    ['from', '2099-02-01'],
    ['to', 'not-a-date'],
  ])('rejects %s=%s (not an ISO 8601 date-time)', async (field, value) => {
    await expectInvalid(`${field}=${encodeURIComponent(value)}`, field);
  });

  it.each([
    ['minPrice', '-1'],
    ['minPrice', '1.5'],
    ['minPrice', 'abc'],
    ['minPrice', '10000001'],
    ['maxPrice', '-100'],
    ['maxPrice', '2.25'],
    ['maxPrice', '1e3'],
  ])('rejects %s=%s (prices are whole cents from 0 to 10,000,000)', async (field, value) => {
    await expectInvalid(`${field}=${encodeURIComponent(value)}`, field);
  });

  it('rejects an unknown category', async () => {
    await expectInvalid('category=opera', 'category');
  });

  it('rejects a date range whose from is after to', async () => {
    await expectInvalid('from=2099-03-01T00:00:00Z&to=2099-02-01T00:00:00Z', 'to');
  });

  it('rejects a price range whose minPrice is above maxPrice', async () => {
    await expectInvalid('minPrice=5000&maxPrice=4999', 'maxPrice');
  });

  it('accepts ranges whose two ends are equal', async () => {
    const response = await search(
      'from=2099-03-01T00:00:00Z&to=2099-03-01T00:00:00Z&minPrice=500&maxPrice=500',
    );

    expect(response.status).toBe(200);
  });

  it.each([['colour=red'], ['page=2'], ['sort=price']])(
    'rejects the unknown query parameter in %s',
    async (query) => {
      await expectInvalid(query, query.split('=')[0]!);
    },
  );

  it('rejects a filter given twice', async () => {
    await expectInvalid('q=rock&q=jazz', 'q');
  });

  it('rejects a q or venue longer than 150 characters', async () => {
    await expectInvalid(`q=${'a'.repeat(151)}`, 'q');
    await expectInvalid(`venue=${'v'.repeat(151)}`, 'venue');
  });
});
