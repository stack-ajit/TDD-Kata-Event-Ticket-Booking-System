import { isUniqueViolation } from '../../db/errors.js';
import { AppError } from '../../errors/app-error.js';
import type { PasswordHasher } from '../../lib/password.js';
import type { Role, TokenService } from '../../lib/tokens.js';
import type { RegisterInput } from './auth.schemas.js';
import type { UserRecord, UserRepository } from './user.repository.js';

/** What the API returns for a user: never the password hash. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export interface AuthService {
  register(input: RegisterInput): Promise<AuthResult>;
}

interface AuthServiceDeps {
  users: UserRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
}

function toPublicUser({ id, name, email, role }: UserRecord): PublicUser {
  return { id, name, email, role };
}

export function createAuthService({ users, hasher, tokens }: AuthServiceDeps): AuthService {
  return {
    async register({ name, email, password }) {
      const passwordHash = await hasher.hash(password);
      const user = await users.create({ name, email, passwordHash }).catch((error: unknown) => {
        // The UNIQUE index decides, so two simultaneous sign-ups cannot both succeed.
        if (isUniqueViolation(error)) {
          throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
        }
        throw error;
      });
      const token = await tokens.sign({ id: user.id, role: user.role });
      return { user: toPublicUser(user), token };
    },
  };
}
