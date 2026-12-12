import type { PrismaClient } from '../../db/prisma.js';
import type { Role } from '../../lib/tokens.js';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: Role;
  passwordHash: string;
}

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

/** Data access for users. Services depend on this interface, not on Prisma. */
export interface UserRepository {
  create(user: NewUser): Promise<UserRecord>;
  findByEmail(email: string): Promise<UserRecord | null>;
}

export function createPrismaUserRepository(prisma: PrismaClient): UserRepository {
  return {
    create: (user) => prisma.user.create({ data: user }),
    findByEmail: (email) => prisma.user.findUnique({ where: { email } }),
  };
}
