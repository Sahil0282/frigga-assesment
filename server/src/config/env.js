import 'dotenv/config';
import { z } from 'zod';

const boolString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5050),
  MONGO_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/pulsecheck'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters long'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  ALLOW_PRIVATE_TARGETS: boolString.default(false),
  // Secure cookies need HTTPS; defaults to on in production. Set false only for plain-http local runs.
  COOKIE_SECURE: boolString.optional(),
  SCHEDULER_ENABLED: boolString.default(true),
  SCHEDULER_TICK_MS: z.coerce.number().int().min(1000).default(5000),
  CHECK_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
  CHECK_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return Object.freeze(parsed.data);
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
export const cookieSecure = env.COOKIE_SECURE ?? isProduction;
