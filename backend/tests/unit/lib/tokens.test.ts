import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { createJwtTokenService, InvalidTokenError } from '../../../src/lib/tokens.js';

const SECRET = 'unit-test-secret-that-is-long-enough-for-hs256';
const key = new TextEncoder().encode(SECRET);
const tokens = createJwtTokenService(SECRET, 3600);
const userId = '0ef61c12-4ea6-47ad-8c83-b2fb8e084f18';

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** Signs arbitrary claims with the test secret, to build edge-case tokens. */
function signWith(claims: Record<string, unknown>, options: { alg?: string; exp?: number } = {}) {
  const jwt = new SignJWT(claims).setProtectedHeader({ alg: options.alg ?? 'HS256' }).setIssuedAt();
  if (options.exp !== undefined) jwt.setExpirationTime(options.exp);
  else jwt.setExpirationTime('1h');
  return jwt.sign(key);
}

describe('TokenService.verify', () => {
  it('returns the user id and role from a token it signed', async () => {
    const token = await tokens.sign({ id: userId, role: 'admin' });

    await expect(tokens.verify(token)).resolves.toEqual({ id: userId, role: 'admin' });
  });

  it('rejects an expired token', async () => {
    const oneMinuteAgo = Math.floor(Date.now() / 1000) - 60;
    const token = await signWith({ sub: userId, role: 'user' }, { exp: oneMinuteAgo });

    await expect(tokens.verify(token)).rejects.toThrow(InvalidTokenError);
  });

  it('rejects a token signed with a different secret', async () => {
    const other = createJwtTokenService('a-different-secret-that-is-also-long-enough', 3600);
    const token = await other.sign({ id: userId, role: 'user' });

    await expect(tokens.verify(token)).rejects.toThrow(InvalidTokenError);
  });

  it('rejects a token whose payload was edited to claim admin', async () => {
    const token = await tokens.sign({ id: userId, role: 'user' });
    const [header, payload, signature] = token.split('.');
    const claims = JSON.parse(Buffer.from(payload!, 'base64url').toString());
    const tampered = `${header}.${base64url({ ...claims, role: 'admin' })}.${signature}`;

    await expect(tokens.verify(tampered)).rejects.toThrow(InvalidTokenError);
  });

  it('rejects an unsigned token with alg "none"', async () => {
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({
      sub: userId,
      role: 'admin',
      iat: now,
      exp: now + 3600,
    })}.`;

    await expect(tokens.verify(unsigned)).rejects.toThrow(InvalidTokenError);
  });

  it('rejects a token signed with another algorithm, even with the right secret', async () => {
    const token = await signWith({ sub: userId, role: 'user' }, { alg: 'HS512' });

    await expect(tokens.verify(token)).rejects.toThrow(InvalidTokenError);
  });

  it.each([
    ['missing sub', { role: 'user' }],
    ['sub that is not a UUID', { sub: 'not-a-uuid', role: 'user' }],
    ['missing role', { sub: userId }],
    ['unknown role', { sub: userId, role: 'superuser' }],
  ])('rejects a correctly signed token with %s', async (_label, claims) => {
    const token = await signWith(claims);

    await expect(tokens.verify(token)).rejects.toThrow(InvalidTokenError);
  });

  it.each([['not-a-jwt'], [''], ['a.b.c']])('rejects malformed input %j', async (input) => {
    await expect(tokens.verify(input)).rejects.toThrow(InvalidTokenError);
  });
});
