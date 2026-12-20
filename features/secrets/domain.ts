import { z } from 'zod';

/** Spec 021 (D-034): the secrets of a project's application. */
export const SECRET_LIMIT = 40;
export const SECRET_VALUE_MAX = 8 * 1024;
export const REASON_MAX = 300;

export const SecretScope = z.enum(['development', 'production']);
export type SecretScope = z.infer<typeof SecretScope>;

const NAME = /^[A-Z][A-Z0-9_]{1,63}$/;

/** Names of the sandbox, of Pono and of the agents: an application secret never replaces them. */
const RESERVED = new Set([
  'HOME',
  'PATH',
  'LANG',
  'PORT',
  'USER',
  'SHELL',
  'PWD',
  'TERM',
  'TMPDIR',
  'HOSTNAME',
  'NODE_OPTIONS',
  'NODE_PATH',
  'DATABASE_URL',
]);
const RESERVED_PREFIXES = [
  'PONO_',
  'ANTHROPIC_',
  'CLAUDE_',
  'OPENAI_',
  'CODEX_',
  'LD_',
  'GIT_',
  'NPM_CONFIG_',
];

export type NameCheck =
  { ok: true; name: string } | { ok: false; code: 'secret_name_invalid' | 'secret_name_reserved' };

/** A secret's name: upper-case letters, digits and `_`, not one of the sandbox's own. */
export function checkName(raw: string): NameCheck {
  const name = raw.trim();
  if (!NAME.test(name)) return { ok: false, code: 'secret_name_invalid' };
  if (RESERVED.has(name) || RESERVED_PREFIXES.some((p) => name.startsWith(p)))
    return { ok: false, code: 'secret_name_reserved' };
  return { ok: true, name };
}

export type ValueCheck =
  | { ok: true }
  | { ok: false; code: 'secret_value_empty' | 'secret_value_too_long' | 'secret_value_invalid' };

/** A value: not empty, 8 KiB at most, no NUL byte (a shell variable cannot hold one). */
export function checkValue(value: string): ValueCheck {
  if (!value.trim()) return { ok: false, code: 'secret_value_empty' };
  if (Buffer.byteLength(value) > SECRET_VALUE_MAX)
    return { ok: false, code: 'secret_value_too_long' };
  if (value.includes('\0')) return { ok: false, code: 'secret_value_invalid' };
  return { ok: true };
}

const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/**
 * The service a secret is for, as a host name (`api.example.com`): an address or a URL gives its
 * host; empty gives null. Addresses of the machine itself or of a private network are refused.
 */
export function checkHost(raw: string): { ok: true; host: string | null } | { ok: false } {
  let host = raw.trim().toLowerCase();
  if (!host) return { ok: true, host: null };
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname;
    } catch {
      return { ok: false };
    }
  }
  host = host.replace(/\.$/, '');
  if (host.length > 253 || !HOST.test(host)) return { ok: false };
  if (
    /^\d+(\.\d+){3}$/.test(host) ||
    host === 'localhost' ||
    /\.(local|internal|localhost)$/.test(host)
  )
    return { ok: false };
  return { ok: true, host };
}

/** The vault context of a value: bound to its project, name and scope. */
export const sealContext = (projectId: string, name: string, scope: SecretScope) =>
  `app-secret:${projectId}:${name}:${scope}`;

/** One value between single quotes for sh: a quote inside becomes `'\''`. */
export const shellQuote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

/**
 * The application's variables as an sh file (evolutions-v3, T3): every value single-quoted, so `&`,
 * `$`, quotes and new lines arrive intact. Names are checked before they get here.
 */
export function envFile(variables: Record<string, string>): string {
  const lines = Object.keys(variables)
    .sort()
    .map((name) => `export ${name}=${shellQuote(variables[name]!)}`);
  return `# Written by Pono: the application's variables. Never commit this file.\n${lines.join('\n')}\n`;
}

/**
 * A command that loads the file and prints each name with the byte length it received, so Pono
 * checks the application got every value whole without the value ever leaving the sandbox.
 */
export function envCheckCommand(file: string, names: readonly string[]): string {
  const safe = names.filter((n) => NAME.test(n));
  if (!safe.length) return `test -f ${file} && echo app-env-ok`;
  return `. ${file} && for n in ${safe.join(' ')}; do printf '%s ' "$n"; eval "printf %s \\"\\$$n\\"" | wc -c; done && echo app-env-ok`;
}

/** Names whose received length differs from the value's: empty when every value arrived whole. */
export function envMismatches(output: string, variables: Record<string, string>): string[] {
  const got = new Map<string, number>();
  for (const line of output.split('\n')) {
    const match = /^([A-Z][A-Z0-9_]*) +(\d+)\s*$/.exec(line.trim());
    if (match) got.set(match[1]!, Number(match[2]));
  }
  return Object.keys(variables).filter((n) => got.get(n) !== Buffer.byteLength(variables[n]!));
}

/** What the agent is told of the application's secrets: names only, never a value. */
export function secretsNote(names: readonly string[], file: string): string {
  const given = names.length
    ? `The application's secrets given by the person are in your environment and in ${file}: ${names.join(', ')}.`
    : 'The person has given no application secret yet.';
  return `${given} Read them from the environment (process.env); never write a value into a file, a commit or a message. When the application needs a key that is missing (an e-mail or payment service, for instance), call request_secret with its name and why, build so the application works without it (a clear message where it is used), and go on. A secret given later is added to ${file}: load it with « . ${file} » before starting the application again.`;
}
