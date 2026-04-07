import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(8080),
  DATABASE_URL: z.string().url().optional(),
  REDIS_URL: z.string().url().optional(),
  SEC_USER_AGENT: z.string().min(1).default('EDGARRiskTracker/0.1 (test@example.com)'),
  SEC_RATE_LIMIT_RPS: z.coerce.number().int().positive().default(5),
  SEC_MAX_CONCURRENCY: z.coerce.number().int().positive().default(3),
  GEMINI_API_KEY: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let env: Env | null = null;

export function getEnv(): Env {
  if (env) {
    return env;
  }

  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    throw new Error(
      `Invalid environment variables: ${parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ')}`
    );
  }

  env = parsed.data;
  return env;
}
