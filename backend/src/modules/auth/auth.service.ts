import { isUniqueViolation } from '../../db/errors.js';
import { AppError } from '../../errors/app-error.js';
import type { PasswordHasher } from '../../lib/password.js';
import type { Role, TokenService } from '../../lib/tokens.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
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
  login(input: LoginInput): Promise<AuthResult>;
}

interface AuthServiceDeps {
  users: UserRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
}

/** One message for unknown email and wrong password, so accounts cannot be discovered. */
const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');

function toPublicUser({ id, name, email, role }: UserRecord): PublicUser {
  return { id, name, email, role };
}

export function createAuthService({ users, hasher, tokens }: AuthServiceDeps): AuthService {
  /**
   * A real bcrypt hash of a throwaway value, made once with the same cost as
   * user hashes. Comparing against it for unknown emails makes them take as
   * long as a wrong password, so response times do not reveal which emails exist.
   */
  let dummyHash: Promise<string> | undefined;
  const getDummyHash = () => (dummyHash ??= hasher.hash('timing-safeguard-dummy-password'));

  async function issueToken(user: UserRecord): Promise<AuthResult> {
    const token = await tokens.sign({ id: user.id, role: user.role });
    return { user: toPublicUser(user), token };
  }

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
      return issueToken(user);
    },

    async login({ email, password }) {
      const user = await users.findByEmail(email);
      if (!user) {
        await hasher.compare(password, await getDummyHash());
        throw invalidCredentials();
      }
      const matches = await hasher.compare(password, user.passwordHash);
      if (!matches) throw invalidCredentials();
      return issueToken(user);
    },
  };
}
