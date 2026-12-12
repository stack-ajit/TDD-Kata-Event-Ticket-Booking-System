import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

export type Role = 'user' | 'admin';

export interface TokenSubject {
  id: string;
  role: Role;
}

/** Thrown for any token that must not be trusted. The reason is deliberately not exposed. */
export class InvalidTokenError extends Error {
  constructor() {
    super('Invalid or expired token.');
    this.name = 'InvalidTokenError';
  }
}

export interface TokenService {
  sign(subject: TokenSubject): Promise<string>;
  verify(token: string): Promise<TokenSubject>;
}

/** The only claims we trust, checked after the signature is verified. */
const claimsSchema = z.object({
  sub: z.uuid(),
  role: z.enum(['user', 'admin']),
});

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

    async verify(token) {
      try {
        // algorithms pins HS256: "none", HS512 and RS256 tokens are refused.
        // jwtVerify checks the signature and exp before returning the payload.
        const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
        const claims = claimsSchema.parse(payload);
        return { id: claims.sub, role: claims.role };
      } catch {
        throw new InvalidTokenError();
      }
    },
  };
}
