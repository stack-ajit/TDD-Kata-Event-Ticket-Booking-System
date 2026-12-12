import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

/**
 * Starts the real server entry point in a child process with the given
 * JWT_SECRET. Only failure cases are tested here: a valid config would start
 * a server that keeps running.
 */
function startServerWith(jwtSecret: string) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
    env: { ...process.env, JWT_SECRET: jwtSecret, PORT: '0' },
    encoding: 'utf8',
    timeout: 8_000,
  });
}

describe('server startup', () => {
  it.each([
    ['is empty', ''],
    ['is too short', 'short-secret'],
  ])(
    'exits with code 1 when JWT_SECRET %s',
    (_label, secret) => {
      const result = startServerWith(secret);

      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/Invalid configuration/);
      expect(result.stderr).toMatch(/JWT_SECRET/);
    },
    20_000,
  );
});
