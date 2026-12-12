import { z } from 'zod';

/** bcrypt only reads the first 72 bytes of a password, so longer ones are rejected. */
export const MAX_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_CHARACTERS = 8;

/** Emails are stored lowercased and trimmed (matches the users table CHECK). */
export const emailSchema = z
  .string({ error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Email must be a valid email address.' }));

/**
 * Length is measured in UTF-8 bytes, not string.length: "é" is 1 character
 * but 2 bytes, and an emoji is 2 UTF-16 units but 4 bytes.
 */
const password = z
  .string({ error: 'Password is required.' })
  .refine((value) => Array.from(value).length >= MIN_PASSWORD_CHARACTERS, {
    error: `Password must be at least ${MIN_PASSWORD_CHARACTERS} characters.`,
  })
  .refine((value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES, {
    error: `Password must be at most ${MAX_PASSWORD_BYTES} bytes in UTF-8.`,
  });

export const nameSchema = z
  .string({ error: 'Name is required.' })
  .trim()
  .min(1, { error: 'Name is required.' })
  .max(100, { error: 'Name must be at most 100 characters.' });

/** Body of POST /api/auth/register. Unknown fields, such as role, are stripped. */
export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password,
});

export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * Body of POST /api/auth/login. The 72-byte limit applies here too: bcrypt
 * would otherwise compare only the first 72 bytes and accept a longer,
 * different password. No minimum length, so error messages reveal nothing.
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ error: 'Password is required.' })
    .min(1, { error: 'Password is required.' })
    .refine((value) => Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES, {
      error: `Password must be at most ${MAX_PASSWORD_BYTES} bytes in UTF-8.`,
    }),
});

export type LoginInput = z.infer<typeof loginSchema>;
