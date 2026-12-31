import { z } from 'zod';

/** Every variable the server reads. `.env.example` documents each one. */
/** An empty value (as in .env.example) means "not configured". */
const optional = z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional());

const logins = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((login) => login.trim())
      .filter(Boolean),
  );

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  DATABASE_URL: optional,
  // The role that owns the tables, for migrations only; the server runs as DATABASE_URL.
  DATABASE_OWNER_URL: optional,
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  // The console's public address: identity providers come back there.
  PONO_PUBLIC_URL: z.url().default('http://localhost:3000'),
  // 32 random bytes in base64: seals agent connections and secrets (the vault).
  PONO_SECRETS_KEY: optional,
  PONO_GITHUB_CLIENT_ID: optional,
  // Where the projects' databases are created (Pono's own account at the host, D-015).
  PONO_DATABASE_HOST_TOKEN: optional,
  PONO_DATABASE_HOST_ORG: optional,
  PONO_DATABASE_HOST_REGION: z.string().default('aws-eu-central-1'),
  PONO_GITHUB_CLIENT_SECRET: optional,
  // Where the projects' sandboxes run (Pono's own account at the host, D-016).
  PONO_SANDBOX_HOST_TOKEN: optional,
  PONO_SANDBOX_HOST_REGION: z.enum(['eu', 'us']).default('eu'),
  PONO_SANDBOX_MONTHLY_CAP_USD: z.coerce.number().positive().default(10),
  /** What each person may spend once with the included agent (spec 064); empty or 0: no such agent. */
  PONO_INCLUDED_USD_PER_PERSON: z.coerce.number().min(0).max(20).default(0),
  // The model relay's address as a sandbox reaches it; defaults to PONO_PUBLIC_URL + /relay/model.
  PONO_RELAY_URL: z.preprocess((v) => (v === '' ? undefined : v), z.url().optional()),
  // The code host's app (spec 008, E4): one-hour tokens for one repository, signed webhooks.
  PONO_CODE_HOST_APP_ID: optional,
  // The app's PEM private key, base64-encoded on one line.
  PONO_CODE_HOST_APP_KEY: optional,
  PONO_CODE_HOST_WEBHOOK_SECRET: optional,
  // Where Pono keeps the bare mirrors of the projects' repositories.
  PONO_MIRRORS_DIR: z.string().default('./data/mirrors'),
  // A Chromium executable that photographs the works' applications (spec 010); empty: no images.
  PONO_BROWSER_PATH: optional,
  // PostgreSQL's `pg_dump`, version 17 or later: the copies of a project's database (spec 030).
  PONO_PG_DUMP_PATH: optional,
  /** `auto`: a server starting on skills no bench pass was made on starts one (spec 024). */
  PONO_BENCH: z.enum(['off', 'auto']).default('off'),
  /** The agent the bench always builds with, so that two passes compare (spec 024). */
  PONO_BENCH_AGENT: z
    .string()
    .regex(/^[a-z][a-z0-9-]*$/)
    .default('codex'),
  // Image generation for the agents (spec 018b): the account and a token limited to it; empty: none.
  // Pono's own « À décider » e-mails (spec 027): without them, the screen alone tells.
  PONO_MAIL_KEY: optional,
  PONO_MAIL_FROM: optional,
  PONO_IMAGES_ACCOUNT_ID: optional,
  PONO_IMAGES_TOKEN: optional,
  // Comma-separated logins that get the admin role at sign-in.
  PONO_ADMIN_LOGINS: logins,
  // Comma-separated logins allowed to sign in, with the administrators; empty: everyone (spec 059).
  PONO_SIGN_IN_LOGINS: logins,
  // "1" offers the local sign-in; the server ignores it in production.
  PONO_DEV_SIGN_IN: z.enum(['0', '1']).default('0'),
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
