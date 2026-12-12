import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from '../../helpers/app.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp();
const validBody = { name: 'Asha Rao', email: 'asha@example.com', password: 'correct-horse-9' };

function register(body: object) {
  return request(app).post('/api/auth/register').send(body);
}

/** Asserts a 400 VALIDATION_ERROR that names the given field. */
function expectFieldError(response: request.Response, field: string) {
  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe('VALIDATION_ERROR');
  expect(response.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
}

describe('POST /api/auth/register validation', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it.each([
    ['missing', undefined],
    ['blank', '   '],
    ['longer than 100 characters', 'a'.repeat(101)],
  ])('rejects a name that is %s', async (_label, name) => {
    expectFieldError(await register({ ...validBody, name }), 'name');
  });

  it.each([
    ['missing', undefined],
    ['not an email', 'not-an-email'],
  ])('rejects an email that is %s', async (_label, email) => {
    expectFieldError(await register({ ...validBody, email }), 'email');
  });

  it('rejects a password shorter than 8 characters', async () => {
    expectFieldError(await register({ ...validBody, password: 'short7!' }), 'password');
  });

  describe('72-byte password limit (bcrypt ignores bytes after 72)', () => {
    it.each([
      ['72 ASCII characters', 'a'.repeat(72)],
      ['36 two-byte characters (72 bytes)', 'é'.repeat(36)],
      ['18 four-byte emoji (72 bytes)', '\u{1F600}'.repeat(18)],
    ])('accepts %s', async (_label, password) => {
      expect(Buffer.byteLength(password, 'utf8')).toBe(72);

      const response = await register({ ...validBody, password });

      expect(response.status).toBe(201);
    });

    it.each([
      ['73 ASCII characters', 'a'.repeat(73)],
      ['37 characters that are 73 bytes', 'é'.repeat(36) + 'a'],
      ['19 emoji (76 bytes, but only 38 UTF-16 units)', '\u{1F600}'.repeat(19)],
    ])('rejects %s', async (_label, password) => {
      expect(Buffer.byteLength(password, 'utf8')).toBeGreaterThan(72);

      const response = await register({ ...validBody, password });

      expectFieldError(response, 'password');
      expect(JSON.stringify(response.body.error.details)).toMatch(/72 bytes/);
    });
  });

  it('rejects a second registration with the same email, in any letter case, with 409', async () => {
    await register(validBody);

    const response = await register({ ...validBody, name: 'Other', email: 'ASHA@example.com' });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'EMAIL_TAKEN',
      message: 'An account with this email already exists.',
      details: [],
    });
    const { rows } = await testPool.query(`SELECT count(*)::int AS count FROM users`);
    expect(rows[0].count).toBe(1);
  });

  it('rejects a body that is not a JSON object', async () => {
    const response = await request(app).post('/api/auth/register').send([1, 2, 3]);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
