import { z } from 'zod';

/** Thrown when environment variables are missing or invalid. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/** bcrypt cost factor shared by the API and the admin seed script. */
export const bcryptCostSchema = z.coerce.number().int().min(4).max(15).default(12);

/**
 * Lists every problem as "- NAME: message". Messages come from our schemas,
 * never from the values themselves, so secrets are not echoed.
 */
export function configErrorFrom(error: z.ZodError): ConfigError {
  const problems = error.issues.map((issue) => `- ${issue.path.join('.')}: ${issue.message}`);
  return new ConfigError(`Invalid configuration:\n${problems.join('\n')}`);
}

const PLACEHOLDER_SECRET = 'replace-me-with-a-long-random-secret';

const envSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65535).default(4000),
  DATABASE_URL: z.string({ error: 'DATABASE_URL is required' }).min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z
    .string({ error: 'JWT_SECRET is required' })
    .min(32, 'JWT_SECRET must be at least 32 characters')
    .refine((secret) => secret !== PLACEHOLDER_SECRET, {
      message: 'JWT_SECRET must be changed from the .env.example placeholder',
    }),
  BCRYPT_COST: bcryptCostSchema,
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1)
    .default(15 * 60 * 1000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  // Exactly "true" or "false": a typo fails at startup instead of guessing.
  DOCS_ENABLED: z
    .enum(['true', 'false'], { error: 'DOCS_ENABLED must be true or false' })
    .default('true'),
});

export interface AppConfig {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  /** Access tokens expire after one hour (design section 2). */
  jwtExpiresInSeconds: number;
  bcryptCost: number;
  corsOrigin: string;
  /** Per-IP limit shared by every /api/auth route (login and register). */
  authRateLimit: { windowMs: number; max: number };
  /** Serve Swagger UI and the OpenAPI file at /api/docs (public; on by default). */
  docsEnabled: boolean;
}

/**
 * Validates environment variables and returns typed config.
 * Called explicitly by server.ts, never at import time, so tests can import
 * the app freely and test bad config on purpose.
 */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) throw configErrorFrom(result.error);
  const values = result.data;
  return {
    port: values.PORT,
    databaseUrl: values.DATABASE_URL,
    jwtSecret: values.JWT_SECRET,
    jwtExpiresInSeconds: 3600,
    bcryptCost: values.BCRYPT_COST,
    corsOrigin: values.CORS_ORIGIN,
    authRateLimit: { windowMs: values.AUTH_RATE_LIMIT_WINDOW_MS, max: values.AUTH_RATE_LIMIT_MAX },
    docsEnabled: values.DOCS_ENABLED === 'true',
  };
}
