import { describe, expect, it } from 'vitest';
import { ConfigError } from '../../../src/config/env.js';
import { loadSeedConfig } from '../../../src/seed/admin-seed.js';

const STRONG_PASSWORD = 'Str0ng-Admin-Passw0rd';

const validEnv = {
  DATABASE_URL: 'postgresql://ticketing:ticketing@localhost:5432/ticketing',
  ADMIN_NAME: '  Site Admin  ',
  ADMIN_EMAIL: '  Admin@Example.COM ',
  ADMIN_PASSWORD: STRONG_PASSWORD,
};

function errorFor(env: Record<string, string | undefined>): ConfigError {
  try {
    loadSeedConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error('expected loadSeedConfig to throw');
}

describe('loadSeedConfig', () => {
  it('returns the admin details, normalised, with the default bcrypt cost', () => {
    expect(loadSeedConfig(validEnv)).toEqual({
      databaseUrl: validEnv.DATABASE_URL,
      bcryptCost: 12,
      admin: { name: 'Site Admin', email: 'admin@example.com', password: STRONG_PASSWORD },
    });
  });

  it('uses BCRYPT_COST, the same setting the API uses', () => {
    expect(loadSeedConfig({ ...validEnv, BCRYPT_COST: '4' }).bcryptCost).toBe(4);
  });

  it.each([
    ['ADMIN_NAME', { ADMIN_NAME: undefined }],
    ['ADMIN_EMAIL', { ADMIN_EMAIL: 'not-an-email' }],
    ['DATABASE_URL', { DATABASE_URL: undefined }],
  ])('rejects a missing or invalid %s', (name, override) => {
    expect(errorFor({ ...validEnv, ...override }).message).toContain(name);
  });

  it.each([
    ['missing', undefined],
    ['the .env.example placeholder', 'change-me-please'],
    ['shorter than 12 characters', 'Sh0rt-Pass'],
    ['without an uppercase letter', 'str0ng-admin-passw0rd'],
    ['without a lowercase letter', 'STR0NG-ADMIN-PASSW0RD'],
    ['without a digit', 'Strong-Admin-Password'],
    ['longer than 72 bytes', `Aa1${'x'.repeat(70)}`],
    ['containing the email name', 'Admin-Passw0rd-2027'],
  ])('refuses an ADMIN_PASSWORD that is %s', (_label, password) => {
    const error = errorFor({ ...validEnv, ADMIN_PASSWORD: password });

    expect(error.message).toContain('ADMIN_PASSWORD');
    if (password) expect(error.message).not.toContain(password);
  });
});
