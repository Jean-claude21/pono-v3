import { createHash } from 'node:crypto';

/** The exact list of what is installed, by which Pono knows an application's packages (spec 075). */
export const LOCK_FILE = 'package-lock.json';
/** Between two lots of upkeep, and before the first one. */
export const LOT_DAYS = 30;
const LISTED = 25;

export interface Installed {
  name: string;
  version: string;
  /** Asked by the application itself, not by another package. */
  direct: boolean;
  /** Only used to build or test: visitors never meet it. */
  dev: boolean;
  /** Its authors gave it up, in their words. */
  abandoned: string | null;
}
export interface Flaw {
  name: string;
  title: string;
  severity: string;
  url: string;
}

/** What a lock file installs from the public registry; null when it cannot be read. */
export function installed(
  text: string,
  isPublic: (resolved: string) => boolean,
): Installed[] | null {
  let lock: unknown;
  try {
    lock = JSON.parse(text);
  } catch {
    return null;
  }
  const packages = (lock as { packages?: unknown } | null)?.packages;
  if (!packages || typeof packages !== 'object') return null;
  const all = packages as Record<string, Record<string, unknown>>;
  const root = all[''] ?? {};
  const asked = new Set(
    [root.dependencies, root.devDependencies].flatMap((of) => Object.keys((of as object) ?? {})),
  );
  const found = new Map<string, Installed>();
  for (const [path, one] of Object.entries(all)) {
    const at = path.lastIndexOf('node_modules/');
    if (at < 0 || one.link || typeof one.version !== 'string') continue;
    if (typeof one.resolved !== 'string' || !isPublic(one.resolved)) continue;
    // An alias is installed under another name: the real one is what the flaw is about.
    const name = typeof one.name === 'string' ? one.name : path.slice(at + 13);
    const key = `${name} ${one.version}`;
    const before = found.get(key);
    found.set(key, {
      name,
      version: one.version,
      direct: Boolean(before?.direct) || (at === 0 && asked.has(path.slice(13))),
      dev: Boolean(one.dev) && (before?.dev ?? true),
      abandoned: typeof one.deprecated === 'string' ? one.deprecated : (before?.abandoned ?? null),
    });
  }
  return [...found.values()];
}

export function versionsOf(packages: readonly Installed[]): Record<string, string[]> {
  const versions: Record<string, string[]> = {};
  for (const { name, version } of packages) (versions[name] ??= []).push(version);
  return versions;
}

const oneLine = (text: string, size: number) => text.replace(/\s+/g, ' ').trim().slice(0, size);
export const flawKey = (flaw: Pick<Flaw, 'name' | 'url'>) => `${flaw.name} ${flaw.url}`;

/** Grave when it is high or critical in what visitors reach. */
export const isGrave = (flaw: Flaw, packages: readonly Installed[]) =>
  ['high', 'critical'].includes(flaw.severity) &&
  packages.some((one) => one.name === flaw.name && !one.dev);

/** One line per flaw: what the signal keeps, and what `keysOf` reads back. */
export function flawLines(flaws: readonly Flaw[], packages: readonly Installed[]): string {
  return flaws
    .map((flaw) => {
      const versions = packages.filter((one) => one.name === flaw.name).map((one) => one.version);
      return [
        flaw.name,
        versions.join(', '),
        oneLine(flaw.severity, 20),
        oneLine(flaw.title, 160),
        flaw.url,
      ].join(' · ');
    })
    .join('\n');
}
export const keysOf = (detail: string | null) =>
  (detail ?? '')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(' · ');
      return `${parts[0]} ${parts.at(-1)}`;
    });

export function flawSignal(flaws: readonly Flaw[], packages: readonly Installed[]) {
  const names = [...new Set(flaws.map((flaw) => flaw.name))];
  const print = createHash('sha256').update(flaws.map(flawKey).sort().join('\n')).digest('hex');
  return {
    kind: 'package' as const,
    message: names.slice(0, 5).join(', ') + (names.length > 5 ? ` +${names.length - 5}` : ''),
    detail: flawLines(flaws, packages),
    path: null,
    fingerprint: `package ${print.slice(0, 32)}`,
  };
}

const numbers = (version: string) => /^(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);
/** Whether `latest` is ahead; a version that is not three numbers is never compared. */
export function isBehind(version: string, latest: string): boolean {
  const [have, want] = [numbers(version), numbers(latest)];
  if (!have || !want) return false;
  const at = want.findIndex((n, i) => n !== have[i]);
  return at >= 0 && want[at]! > have[at]!;
}

/** The one lot of the month; null when nothing is old. */
export function lotSignal(
  day: string,
  packages: readonly Installed[],
  light: readonly Flaw[],
  latest: Readonly<Record<string, string>>,
) {
  const direct = packages.filter((one) => one.direct);
  const abandoned = direct.filter((one) => one.abandoned);
  const behind = direct.filter(
    (one) => !one.abandoned && latest[one.name] && isBehind(one.version, latest[one.name]!),
  );
  const lines = [
    ...flawLines(light, packages).split('\n').filter(Boolean),
    ...abandoned.map(
      (one) => `${one.name} ${one.version} · abandoned · ${oneLine(one.abandoned!, 160)}`,
    ),
    ...behind.map((one) => `${one.name} ${one.version} → ${latest[one.name]}`),
  ];
  if (!lines.length) return null;
  const names = [...new Set([...light, ...abandoned, ...behind].map((one) => one.name))];
  return {
    kind: 'old' as const,
    message: names.slice(0, 5).join(', ') + (names.length > 5 ? ` +${names.length - 5}` : ''),
    detail:
      lines.slice(0, LISTED).join('\n') +
      (lines.length > LISTED ? `\n+${lines.length - LISTED}` : ''),
    path: null,
    fingerprint: `old ${day}`,
  };
}
