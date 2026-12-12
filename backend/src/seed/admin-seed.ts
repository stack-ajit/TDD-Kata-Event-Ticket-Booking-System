import { z } from 'zod';
import { bcryptCostSchema, configErrorFrom } from '../config/env.js';
import type { PrismaClient } from '../db/prisma.js';
import { isUniqueViolation } from '../db/errors.js';
import type { PasswordHasher } from '../lib/password.js';
import { emailSchema, MAX_PASSWORD_BYTES, nameSchema } from '../modules/auth/auth.schemas.js';

/** Thrown when seeding cannot go ahead safely. The message never contains secrets. */
export class SeedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SeedError';
  }
}

const PLACEHOLDER_PASSWORD = 'change-me-please';
const MIN_ADMIN_PASSWORD_CHARACTERS = 12;

const seedEnvSchema = z
  .object({
    DATABASE_URL: z
      .string({ error: 'DATABASE_URL is required' })
      .min(1, 'DATABASE_URL is required'),
    BCRYPT_COST: bcryptCostSchema,
    ADMIN_NAME: nameSchema,
    ADMIN_EMAIL: emailSchema,
    // An admin account can change every event, so its password must be stronger
    // than a normal user's. Messages describe the rule, never the value.
    ADMIN_PASSWORD: z
      .string({ error: 'ADMIN_PASSWORD is required' })
      .refine((value) => value !== PLACEHOLDER_PASSWORD, {
        error: 'must be changed from the .env.example placeholder',
      })
      .refine((value) => Array.from(value).length >= MIN_ADMIN_PASSWORD_CHARACTERS, {
        error: `must be at least ${MIN_ADMIN_PASSWORD_CHARACTERS} characters`,
      })
      .refine((value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES, {
        error: `must be at most ${MAX_PASSWORD_BYTES} bytes in UTF-8`,
      })
      .refine((value) => /[a-z]/.test(value), { error: 'must contain a lowercase letter' })
      .refine((value) => /[A-Z]/.test(value), { error: 'must contain an uppercase letter' })
      .refine((value) => /[0-9]/.test(value), { error: 'must contain a digit' }),
  })
  .superRefine((env, ctx) => {
    const emailName = env.ADMIN_EMAIL.split('@')[0] ?? '';
    if (emailName.length >= 3 && env.ADMIN_PASSWORD.toLowerCase().includes(emailName)) {
      ctx.addIssue({
        code: 'custom',
        path: ['ADMIN_PASSWORD'],
        message: 'must not contain the name part of ADMIN_EMAIL',
      });
    }
  });

export interface AdminDetails {
  name: string;
  email: string;
  password: string;
}

export interface SeedConfig {
  databaseUrl: string;
  bcryptCost: number;
  admin: AdminDetails;
}

/** Validates the seed script's environment variables. Throws ConfigError. */
export function loadSeedConfig(env: Record<string, string | undefined>): SeedConfig {
  const result = seedEnvSchema.safeParse(env);
  if (!result.success) throw configErrorFrom(result.error);
  const values = result.data;
  return {
    databaseUrl: values.DATABASE_URL,
    bcryptCost: values.BCRYPT_COST,
    admin: { name: values.ADMIN_NAME, email: values.ADMIN_EMAIL, password: values.ADMIN_PASSWORD },
  };
}

export interface SeedAdminOptions {
  prisma: PrismaClient;
  hasher: PasswordHasher;
  admin: AdminDetails;
  log: (line: string) => void;
}

/**
 * Creates the admin account if it does not exist. Safe to run repeatedly:
 * an existing admin is left untouched (its password is not reset), and an
 * existing normal user with that email is never promoted.
 */
export async function seedAdmin({
  prisma,
  hasher,
  admin,
  log,
}: SeedAdminOptions): Promise<'created' | 'exists'> {
  const existing = await prisma.user.findUnique({ where: { email: admin.email } });
  if (existing) return reportExisting(existing.role, admin.email, log);

  try {
    await prisma.user.create({
      data: {
        name: admin.name,
        email: admin.email,
        passwordHash: await hasher.hash(admin.password),
        role: 'admin',
      },
    });
  } catch (error) {
    // Another run created it between our check and insert.
    if (!isUniqueViolation(error)) throw error;
    const raced = await prisma.user.findUniqueOrThrow({ where: { email: admin.email } });
    return reportExisting(raced.role, admin.email, log);
  }

  log(`Admin account created for ${admin.email}.`);
  return 'created';
}

function reportExisting(role: string, email: string, log: (line: string) => void): 'exists' {
  if (role !== 'admin') {
    throw new SeedError(
      `An account for ${email} already exists as a normal user. Refusing to promote it; ` +
        'set ADMIN_EMAIL to a different address.',
    );
  }
  log(`Admin account for ${email} already exists. No changes made.`);
  return 'exists';
}
