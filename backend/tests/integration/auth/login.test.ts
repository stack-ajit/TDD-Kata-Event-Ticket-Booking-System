import bcrypt from 'bcryptjs';
import { jwtVerify } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, TEST_CONFIG } from '../../helpers/app.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { testPrisma } from '../../helpers/prisma.js';

const app = createTestApp();
const secretKey = new TextEncoder().encode(TEST_CONFIG.jwtSecret);
const account = { name: 'Asha Rao', email: 'asha@example.com', password: 'correct-horse-9' };
const INVALID_CREDENTIALS = {
  code: 'INVALID_CREDENTIALS',
  message: 'Email or password is incorrect.',
  details: [],
};

function login(body: object) {
  return request(app).post('/api/auth/login').send(body);
}

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await resetDatabase();
    await request(app).post('/api/auth/register').send(account).expect(201);
  });
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('returns 200 with the user and a verified HS256 token expiring in 1 hour (API-02, AUTH-02)', async () => {
    const response = await login({ email: account.email, password: account.password });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      name: 'Asha Rao',
      email: account.email,
      role: 'user',
    });
    expect(JSON.stringify(response.body)).not.toMatch(/password/i);
    const { payload, protectedHeader } = await jwtVerify(response.body.token, secretKey, {
      algorithms: ['HS256'],
    });
    expect(protectedHeader.alg).toBe('HS256');
    expect(payload.sub).toBe(response.body.user.id);
    expect(payload.role).toBe('user');
    expect(payload.exp! - payload.iat!).toBe(3600);
  });

  it('accepts the email in any letter case and with spaces', async () => {
    const response = await login({ email: '  ASHA@Example.com ', password: account.password });

    expect(response.status).toBe(200);
  });

  it('puts the admin role in the token for an admin', async () => {
    const hash = await bcrypt.hash('admin-password-1', 4);
    await testPool.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', 'admin@example.com', $1, 'admin')`,
      [hash],
    );

    const response = await login({ email: 'admin@example.com', password: 'admin-password-1' });

    expect(response.status).toBe(200);
    const { payload } = await jwtVerify(response.body.token, secretKey, { algorithms: ['HS256'] });
    expect(payload.role).toBe('admin');
  });

  it('returns 401 INVALID_CREDENTIALS for a wrong password', async () => {
    const response = await login({ email: account.email, password: 'wrong-password-1' });

    expect(response.status).toBe(401);
    expect(response.body.error).toEqual(INVALID_CREDENTIALS);
  });

  it('returns exactly the same 401 for an unknown email, so accounts cannot be discovered', async () => {
    const wrongPassword = await login({ email: account.email, password: 'wrong-password-1' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'whatever-123' });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('rejects a password over 72 bytes instead of letting bcrypt truncate it', async () => {
    const seventyTwo = 'a'.repeat(72);
    await request(app)
      .post('/api/auth/register')
      .send({ ...account, email: 'long@example.com', password: seventyTwo })
      .expect(201);

    // bcrypt would compare only the first 72 bytes, so this would wrongly match.
    const response = await login({ email: 'long@example.com', password: `${seventyTwo}b` });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['missing email', { password: 'whatever-123' }],
    ['missing password', { email: account.email }],
    ['invalid email', { email: 'not-an-email', password: 'whatever-123' }],
  ])('returns 400 for %s', async (_label, body) => {
    const response = await login(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});
