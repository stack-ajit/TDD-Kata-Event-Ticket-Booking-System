import bcrypt from 'bcryptjs';
import { jwtVerify } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createBcryptHasher } from '../../../src/lib/password.js';
import { seedAdmin, SeedError } from '../../../src/seed/admin-seed.js';
import { createTestApp, TEST_CONFIG } from '../../helpers/app.js';
import { resetDatabase, testPool } from '../../helpers/db.js';
import { testPrisma } from '../../helpers/prisma.js';

const admin = { name: 'Site Admin', email: 'admin@example.com', password: 'Str0ng-Admin-Passw0rd' };
const hasher = createBcryptHasher(4);

function seed() {
  const logs: string[] = [];
  const result = seedAdmin({ prisma: testPrisma, hasher, admin, log: (line) => logs.push(line) });
  return { result, logs };
}

describe('seedAdmin', () => {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await testPrisma.$disconnect();
    await testPool.end();
  });

  it('creates an admin whose password is stored as a bcrypt hash', async () => {
    const { result, logs } = seed();

    await expect(result).resolves.toBe('created');
    const { rows } = await testPool.query('SELECT name, email, role, password_hash FROM users');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: admin.name, email: admin.email, role: 'admin' });
    expect(rows[0].password_hash).not.toBe(admin.password);
    expect(await bcrypt.compare(admin.password, rows[0].password_hash)).toBe(true);
    expect(logs.join('\n')).toContain(admin.email);
    expect(logs.join('\n')).not.toContain(admin.password);
  });

  it('is safe to run again: no duplicate, and the existing account is left unchanged', async () => {
    await seed().result;
    const before = await testPool.query('SELECT id, password_hash FROM users');

    const { result, logs } = seed();

    await expect(result).resolves.toBe('exists');
    const after = await testPool.query('SELECT id, password_hash FROM users');
    expect(after.rows).toEqual(before.rows);
    expect(logs.join('\n')).not.toContain(admin.password);
  });

  it('refuses to promote an existing normal user with the same email', async () => {
    await request(createTestApp())
      .post('/api/auth/register')
      .send({ name: 'Someone', email: admin.email, password: 'their-own-password' })
      .expect(201);

    await expect(seed().result).rejects.toBeInstanceOf(SeedError);
    const { rows } = await testPool.query('SELECT role FROM users');
    expect(rows).toEqual([{ role: 'user' }]);
  });

  it('creates an account that can log in and receives an admin token', async () => {
    await seed().result;

    const response = await request(createTestApp())
      .post('/api/auth/login')
      .send({ email: admin.email, password: admin.password });

    expect(response.status).toBe(200);
    const { payload } = await jwtVerify(
      response.body.token,
      new TextEncoder().encode(TEST_CONFIG.jwtSecret),
      { algorithms: ['HS256'] },
    );
    expect(payload.role).toBe('admin');
  });
});
