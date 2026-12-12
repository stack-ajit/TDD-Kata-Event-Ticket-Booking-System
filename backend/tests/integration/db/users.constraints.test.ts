import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, sqlErrorCode, testPool } from '../../helpers/db.js';

const insertUser = `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)`;
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

describe('users table constraints', () => {
  beforeEach(resetDatabase);
  afterAll(() => testPool.end());

  it('stores a user with a generated id, default role user and a created_at time', async () => {
    const { rows } = await testPool.query(`${insertUser} RETURNING id, role, created_at`, [
      'Asha Rao',
      'asha@example.com',
      'hash',
    ]);

    expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rows[0].role).toBe('user');
    expect(rows[0].created_at).toBeInstanceOf(Date);
  });

  it('rejects a second user with the same email', async () => {
    await testPool.query(insertUser, ['Asha Rao', 'asha@example.com', 'hash']);

    const code = await sqlErrorCode(insertUser, ['Another Asha', 'asha@example.com', 'hash']);

    expect(code).toBe(UNIQUE_VIOLATION);
  });

  it('rejects an email that is not stored lowercased and trimmed', async () => {
    expect(await sqlErrorCode(insertUser, ['Asha Rao', 'Asha@Example.com', 'hash'])).toBe(
      CHECK_VIOLATION,
    );
    expect(await sqlErrorCode(insertUser, ['Asha Rao', ' asha@example.com', 'hash'])).toBe(
      CHECK_VIOLATION,
    );
  });

  it('rejects a role outside user and admin', async () => {
    const code = await sqlErrorCode(
      `INSERT INTO users (name, email, password_hash, role) VALUES ('X', 'x@example.com', 'h', 'owner')`,
    );

    expect(code).toBe('22P02');
  });
});
