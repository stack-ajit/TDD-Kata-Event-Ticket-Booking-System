import bcrypt from 'bcryptjs';

/** Hashes and checks passwords. An interface so services can be unit tested with a fake. */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  compare(plain: string, hash: string): Promise<boolean>;
}

/** bcrypt with the given cost factor (12 in production, 4 in tests). */
export function createBcryptHasher(cost: number): PasswordHasher {
  return {
    hash: (plain) => bcrypt.hash(plain, cost),
    compare: (plain, hash) => bcrypt.compare(plain, hash),
  };
}
