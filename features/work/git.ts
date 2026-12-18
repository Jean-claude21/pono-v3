/**
 * The project's code in the sandbox (spec 008): branch names and the checks Pono runs on the
 * agent's commits before pushing them. Pure functions; the git work itself is in `changes.ts`.
 */

/** A branch is `NNN-slug`: the next number after the repository's branches and specs. */
export function nextBranch(existing: readonly string[], request: string): string {
  const numbers = existing
    .map((name) => /^(?:specs\/)?(\d{3})-/.exec(name.replace(/^refs\/heads\//, ''))?.[1])
    .filter((n): n is string => Boolean(n))
    .map(Number);
  const next = String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(3, '0');
  return `${next}-${slugOf(request)}`;
}

/** A short ASCII slug from the request's first words. */
export function slugOf(request: string): string {
  const words = request
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length > 2)
    .slice(0, 4);
  const slug = words.join('-').slice(0, 32).replace(/-+$/, '');
  return slug || 'change';
}

export const BRANCH_PATTERN = /^[0-9]{3}-[a-z0-9]+(-[a-z0-9]+)*$/;

/** A pull request title: the request's first sentence, 72 characters at most. */
export function prTitle(request: string): string {
  const first = request
    .trim()
    .split(/(?<=[.!?])\s|\n/)[0]!
    .trim()
    .replace(/[.!?]$/, '');
  return first.length > 72 ? `${first.slice(0, 71).trimEnd()}…` : first;
}

/** Changed paths Pono never pushes: the CI of any code host. */
export function ciPaths(paths: readonly string[]): string[] {
  return paths.filter((p) => /^\.[a-z]+\/workflows\//.test(p));
}

/** Secrets that must never leave the sandbox, matched on added lines only. */
const SECRET_PATTERNS: readonly { id: string; pattern: RegExp }[] = [
  { id: 'model_token', pattern: /sk-ant-[a-z0-9]{2,}-[A-Za-z0-9_-]{20,}/ },
  { id: 'model_token', pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/ },
  { id: 'pono_pass', pattern: /pono-pass-[A-Za-z0-9_-]{20,}/ },
  {
    id: 'code_host_token',
    pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/,
  },
  { id: 'private_key', pattern: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/ },
  { id: 'database_url', pattern: /\bpostgres(?:ql)?:\/\/[^\s:@/]+:[^\s@/]{6,}@/ },
  { id: 'cloud_key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: 'chat_token', pattern: /\bxox[abpr]-[A-Za-z0-9-]{10,}/ },
  { id: 'jwt', pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
];

export interface Finding {
  path: string;
  rule: string;
}

/**
 * Secrets in a unified diff (`git diff -U0`): only added lines count, and a finding names the file
 * and the kind of secret, never the value.
 */
export function secretsIn(diff: string, extra: readonly string[] = []): Finding[] {
  const findings: Finding[] = [];
  let path = '';
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      path = line.slice(4).replace(/^b\//, '');
      continue;
    }
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    const added = line.slice(1);
    const hit = SECRET_PATTERNS.find((s) => s.pattern.test(added));
    if (hit) findings.push({ path, rule: hit.id });
    else if (extra.some((value) => value.length >= 8 && added.includes(value)))
      findings.push({ path, rule: 'known_secret' });
  }
  return findings.filter(
    (f, i) => findings.findIndex((g) => g.path === f.path && g.rule === f.rule) === i,
  );
}

/** Largest bundle Pono takes back from a sandbox. */
export const MAX_BUNDLE_BYTES = 50 * 1024 * 1024;

export type Refusal =
  | { rule: 'ci'; path: string }
  | { rule: 'secret'; path: string; kind: string }
  | { rule: 'size'; bytes: number };

export function checkChanges(input: {
  paths: readonly string[];
  diff: string;
  bytes: number;
  knownSecrets?: readonly string[];
}): Refusal[] {
  return [
    ...ciPaths(input.paths).map((path) => ({ rule: 'ci' as const, path })),
    ...secretsIn(input.diff, input.knownSecrets ?? []).map((f) => ({
      rule: 'secret' as const,
      path: f.path,
      kind: f.rule,
    })),
    ...(input.bytes > MAX_BUNDLE_BYTES ? [{ rule: 'size' as const, bytes: input.bytes }] : []),
  ];
}
