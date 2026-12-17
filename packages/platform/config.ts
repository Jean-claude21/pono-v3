import { z } from 'zod';

/** Every variable the server reads. `.env.example` documents each one. */
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  // An empty value (as in .env.example) means "not configured".
  DATABASE_URL: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional()),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type Config = Readonly<z.infer<typeof Env>>;

export class ConfigError extends Error {
  constructor(readonly variables: readonly string[]) {
    // Names only: a value may be a secret and must never reach a log.
    super(`Invalid environment variables: ${variables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

/** Reads and checks the environment once, at start. Fails with the names of bad variables. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError([...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))]);
  }
  return Object.freeze(parsed.data);
}
