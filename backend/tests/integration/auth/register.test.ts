import bcrypt from 'bcryptjs';
import { jwtVerify } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, TEST_CONFIG } from '../../helpers/app.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp();
const secretKey = new TextEncoder().encode(TEST_CONFIG.jwtSecret);
const validBody = { name: 'Asha Rao', email: 'asha@example.com', password: 'correct-horse-9' };

function register(body: object) {
  return request(app).post('/api/auth/register').send(body);
}

describe('POST /api/auth/register', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('creates a user and returns 201 with the user and a token (API-01, AUTH-01)', async () => {
    const response = await register(validBody);

    expect(response.status).toBe(201);
    expect(response.body.user).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: 'Asha Rao',
      email: 'asha@example.com',
      role: 'user',
    });
    expect(typeof response.body.token).toBe('string');
    expect(JSON.stringify(response.body)).not.toMatch(/password/i);
  });

  it('returns a token whose HS256 signature verifies, for this user, expiring in 1 hour', async () => {
    const response = await register(validBody);

    const { payload, protectedHeader } = await jwtVerify(response.body.token, secretKey, {
      algorithms: ['HS256'],
    });
    expect(protectedHeader.alg).toBe('HS256');
    expect(payload.sub).toBe(response.body.user.id);
    expect(payload.role).toBe('user');
    expect(payload.exp! - payload.iat!).toBe(3600);
  });

  it('returns a token that fails verification with any other secret', async () => {
    const response = await register(validBody);
    const wrongKey = new TextEncoder().encode('a-completely-different-secret-of-enough-length');

    expect(response.status).toBe(201);
    await expect(jwtVerify(response.body.token, wrongKey)).rejects.toThrow();
  });

  it('stores a bcrypt hash, never the plain password', async () => {
    await register(validBody);

    const { rows } = await testPool.query(`SELECT password_hash FROM users`);
    const hash: string = rows[0].password_hash;
    expect(hash).not.toBe(validBody.password);
    expect(hash).toMatch(/^\$2[aby]\$04\$/);
    expect(await bcrypt.compare(validBody.password, hash)).toBe(true);
  });

  it('lowercases and trims the email before saving', async () => {
    const response = await register({ ...validBody, email: '  Asha@Example.COM ' });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe('asha@example.com');
  });

  it('ignores a role in the request, so nobody can register as admin', async () => {
    const response = await register({ ...validBody, role: 'admin' });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('user');
    const { rows } = await testPool.query(`SELECT role FROM users`);
    expect(rows[0].role).toBe('user');
  });
});
