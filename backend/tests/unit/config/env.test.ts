import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../../src/config/env.js';

const validEnv = {
  JWT_SECRET: 'a-test-secret-that-is-at-least-32-characters-long',
  DATABASE_URL: 'postgresql://ticketing:ticketing@localhost:5432/ticketing',
};

describe('loadConfig', () => {
  it('returns typed config with defaults for optional values', () => {
    const config = loadConfig(validEnv);

    expect(config).toEqual({
      port: 4000,
      databaseUrl: validEnv.DATABASE_URL,
      jwtSecret: validEnv.JWT_SECRET,
      jwtExpiresInSeconds: 3600,
      bcryptCost: 12,
      corsOrigin: 'http://localhost:5173',
    });
  });

  it('reads optional values when they are set', () => {
    const config = loadConfig({ ...validEnv, PORT: '5000', BCRYPT_COST: '4' });

    expect(config.port).toBe(5000);
    expect(config.bcryptCost).toBe(4);
  });

  it.each([
    ['missing', {}],
    ['empty', { JWT_SECRET: '' }],
    ['shorter than 32 characters', { JWT_SECRET: 'short-secret' }],
    ['the .env.example placeholder', { JWT_SECRET: 'replace-me-with-a-long-random-secret' }],
  ])('rejects a JWT_SECRET that is %s', (_label, override) => {
    const env: Record<string, string | undefined> = {
      ...validEnv,
      JWT_SECRET: undefined,
      ...override,
    };

    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(/JWT_SECRET/);
  });

  it('rejects a missing DATABASE_URL', () => {
    expect(() => loadConfig({ JWT_SECRET: validEnv.JWT_SECRET })).toThrow(/DATABASE_URL/);
  });
});
