import { z } from 'zod';

/** Emails are stored lowercased and trimmed (matches the users table CHECK). */
const email = z.string().transform((value) => value.trim().toLowerCase());

/** Body of POST /api/auth/register. Unknown fields, such as role, are stripped. */
export const registerSchema = z.object({
  name: z.string(),
  email,
  password: z.string(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
