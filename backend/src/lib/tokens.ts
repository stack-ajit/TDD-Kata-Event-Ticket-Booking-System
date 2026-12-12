import { SignJWT } from 'jose';

export type Role = 'user' | 'admin';

export interface TokenSubject {
  id: string;
  role: Role;
}

/** Issues access tokens. Verification is added with the auth middleware (Phase 4). */
export interface TokenService {
  sign(subject: TokenSubject): Promise<string>;
}

/** HS256 JWTs carrying the user id (sub) and role, expiring after expiresInSeconds. */
export function createJwtTokenService(secret: string, expiresInSeconds: number): TokenService {
  const key = new TextEncoder().encode(secret);
  return {
    sign: ({ id, role }) =>
      new SignJWT({ role })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(id)
        .setIssuedAt()
        .setExpirationTime(`${expiresInSeconds}s`)
        .sign(key),
  };
}
