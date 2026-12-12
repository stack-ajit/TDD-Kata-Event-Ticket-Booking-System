import { describe, expect, it, vi } from 'vitest';
import type { PasswordHasher } from '../../../src/lib/password.js';
import type { TokenService } from '../../../src/lib/tokens.js';
import { createAuthService } from '../../../src/modules/auth/auth.service.js';
import type { UserRecord, UserRepository } from '../../../src/modules/auth/user.repository.js';

const storedUser: UserRecord = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Asha Rao',
  email: 'asha@example.com',
  role: 'user',
  passwordHash: 'hash-of-real-password',
};

/** A service wired to fakes, so the calls it makes can be inspected. */
function serviceWith(users: Partial<UserRepository>) {
  const hasher = {
    hash: vi.fn(async (plain: string) => `hash-of-${plain}`),
    compare: vi.fn(async () => false),
  } satisfies PasswordHasher;
  const tokens: TokenService = { sign: vi.fn(async () => 'token'), verify: vi.fn() };
  const repository: UserRepository = {
    create: vi.fn(),
    findByEmail: vi.fn(async () => null),
    ...users,
  };
  return { service: createAuthService({ users: repository, hasher, tokens }), hasher };
}

describe('AuthService.login timing safeguard', () => {
  it('still runs a bcrypt comparison when the email is unknown', async () => {
    const { service, hasher } = serviceWith({ findByEmail: async () => null });

    await expect(
      service.login({ email: 'nobody@example.com', password: 'whatever-123' }),
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });

    expect(hasher.compare).toHaveBeenCalledTimes(1);
    expect(hasher.compare).toHaveBeenCalledWith('whatever-123', expect.any(String));
  });

  it('compares against one dummy hash, created once and reused', async () => {
    const { service, hasher } = serviceWith({ findByEmail: async () => null });

    await service.login({ email: 'a@example.com', password: 'first-try-1' }).catch(() => {});
    await service.login({ email: 'b@example.com', password: 'second-try-2' }).catch(() => {});

    expect(hasher.hash).toHaveBeenCalledTimes(1);
    const dummyHash = await hasher.hash.mock.results[0]!.value;
    expect(hasher.compare).toHaveBeenNthCalledWith(1, 'first-try-1', dummyHash);
    expect(hasher.compare).toHaveBeenNthCalledWith(2, 'second-try-2', dummyHash);
  });

  it('compares against the real hash for a known email', async () => {
    const { service, hasher } = serviceWith({ findByEmail: async () => storedUser });

    await service.login({ email: storedUser.email, password: 'wrong-password' }).catch(() => {});

    expect(hasher.compare).toHaveBeenCalledWith('wrong-password', 'hash-of-real-password');
  });
});
