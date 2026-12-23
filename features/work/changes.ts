import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { AppError } from '@pono/platform';
import { checkChanges, MAX_BUNDLE_BYTES, type Refusal } from './git.ts';
import type { CodeHost, SandboxHost } from './ports.ts';

/**
 * Git without any credential in the sandbox (proof P4, spec 008). Pono keeps a bare mirror of the
 * project's repository, sends the sandbox a bundle, takes the agent's commits back as a bundle
 * into a waiting ref, checks them on its own copy and pushes them itself.
 */
export interface ChangesDeps {
  mirrorsDir: string;
  code: CodeHost;
  host: SandboxHost;
}

export const STAGING = 'staging';
const UPLOAD_CHUNK = 60_000;
// The sandbox host cuts a command's output at 512 KiB: each piece, in base64, stays under it.
export const DOWNLOAD_CHUNK = 360_000;

/** Runs git; an error never carries the command line (it may hold the auth header). */
function git(dir: string, args: string[], extraHeader?: string): Promise<string> {
  const full = [
    ...(extraHeader ? ['-c', `http.extraHeader=${extraHeader}`] : []),
    '-C',
    dir,
    ...args,
  ];
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      full,
      { maxBuffer: 256 * 1024 * 1024, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (error) {
          const reason = String(stderr || error.message)
            .replace(/(authorization:|AUTHORIZATION:)[^\n]*/gi, '$1 [hidden]')
            .slice(0, 300);
          reject(
            Object.assign(new AppError('git_failed', 502), {
              cause: new Error(`git ${args[0]}: ${reason}`),
            }),
          );
        } else resolve(stdout);
      },
    );
  });
}

export const mirrorDir = (deps: Pick<ChangesDeps, 'mirrorsDir'>, fullName: string) =>
  join(deps.mirrorsDir, fullName.replace(/[^A-Za-z0-9._-]+/g, '__'));

/** The mirror, created if missing, then brought up to date with every branch of the repository. */
export async function refreshMirror(
  deps: ChangesDeps,
  fullName: string,
  token: string,
): Promise<string> {
  const dir = mirrorDir(deps, fullName);
  if (!existsSync(join(dir, 'HEAD'))) {
    await mkdir(dir, { recursive: true });
    await git(dir, ['init', '-q', '--bare']);
  }
  await git(
    dir,
    ['fetch', '-q', '--prune', deps.code.gitUrl(fullName), '+refs/heads/*:refs/heads/*'],
    deps.code.gitAuthHeader(token),
  );
  return dir;
}

/** The texts of files at a ref of the mirror; null when a file is not there (spec 014). */
export async function filesAt(
  dir: string,
  ref: string,
  paths: readonly string[],
): Promise<Record<string, string | null>> {
  const texts: Record<string, string | null> = {};
  for (const path of paths)
    texts[path] = await git(dir, ['show', `${ref}:${path}`]).catch(() => null);
  return texts;
}

/** Every file path of a branch. */
export const pathsAt = async (dir: string, ref: string): Promise<string[]> =>
  (await git(dir, ['ls-tree', '-r', '-z', '--name-only', ref])).split('\0').filter(Boolean);

/** Branch names and spec folders, for the next number. */
export async function namesIn(dir: string): Promise<string[]> {
  const heads = (await git(dir, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']))
    .split('\n')
    .filter(Boolean);
  const specs = await git(dir, ['ls-tree', '--name-only', `${STAGING}:specs`]).catch(() => '');
  return [
    ...heads,
    ...specs
      .split('\n')
      .filter(Boolean)
      .map((s) => `specs/${s}`),
  ];
}

async function upload(host: SandboxHost, externalId: string, file: string, target: string) {
  const b64 = (await readFile(file)).toString('base64');
  await host.run(externalId, `rm -f ${target}.b64`, 30_000);
  for (let i = 0; i < b64.length; i += UPLOAD_CHUNK) {
    await host.run(
      externalId,
      `printf %s '${b64.slice(i, i + UPLOAD_CHUNK)}' >> ${target}.b64`,
      60_000,
    );
  }
  const done = await host.run(
    externalId,
    `base64 -d ${target}.b64 > ${target} && rm ${target}.b64 && wc -c < ${target}`,
    60_000,
  );
  if (Number(done.stdout.trim()) <= 0) throw new AppError('git_failed', 502);
}

/**
 * The work folder on `branch`: from the branch if it was pushed already, else from staging (or
 * the default branch). Whatever an earlier work left uncommitted is dropped. Returns the commit the
 * work starts from.
 */
export async function sendCode(
  deps: ChangesDeps,
  input: {
    externalId: string;
    mirror: string;
    dir: string;
    branch: string;
    /**
     * The branch's last delivery failed (018b): its commits are only in the sandbox. The branch is
     * kept when it extends Pono's copy, and the base returned is where it started, so the next
     * delivery takes them all.
     */
    keepUndelivered?: boolean;
  },
): Promise<string> {
  const file = join(tmpdir(), `pono-in-${randomBytes(6).toString('hex')}.bundle`);
  try {
    await git(input.mirror, ['bundle', 'create', '-q', file, '--all']);
    await upload(deps.host, input.externalId, file, '~/pono/in.bundle');
  } finally {
    await rm(file, { force: true });
  }
  const { dir, branch } = input;
  const result = await deps.host.run(
    input.externalId,
    [
      `mkdir -p ${dir}`,
      `cd ${dir}`,
      `([ -d .git ] || git init -q)`,
      `(git remote get-url origin >/dev/null 2>&1 && git remote set-url origin ~/pono/in.bundle || git remote add origin ~/pono/in.bundle)`,
      `git fetch -q --prune origin '+refs/heads/*:refs/remotes/origin/*'`,
      `git config user.name "Pono agent" && git config user.email agent@pono.invalid`,
      `(git reset -q --hard 2>/dev/null; git clean -qfd)`,
      `if [ ${input.keepUndelivered ? 1 : 0} = 1 ] && git rev-parse -q --verify refs/heads/${branch} >/dev/null && start=$(git rev-parse -q --verify origin/${branch} || git rev-parse -q --verify origin/${STAGING}) && git merge-base --is-ancestor $start ${branch}; then git checkout -q ${branch} && echo $start; else (if git rev-parse -q --verify origin/${branch} >/dev/null; then git checkout -q -B ${branch} origin/${branch}; elif git rev-parse -q --verify origin/${STAGING} >/dev/null; then git checkout -q -B ${branch} origin/${STAGING}; else git checkout -q -B ${branch} origin/HEAD 2>/dev/null || git checkout -q -B ${branch} $(git for-each-ref --format='%(refname)' refs/remotes/origin | head -1); fi) && git rev-parse HEAD; fi`,
    ].join(' && '),
    300_000,
  );
  const base = result.stdout.trim().split('\n').pop() ?? '';
  if (!/^[0-9a-f]{40}$/.test(base)) throw new AppError('git_failed', 502);
  return base;
}

export type Delivery =
  | { state: 'nothing' }
  | { state: 'refused'; refusals: Refusal[]; sha: string }
  | {
      state: 'ready';
      sha: string;
      paths: string[];
      commits: number;
      /** Counted by Pono on its own copy (spec 010). */
      stats: { files: number; insertions: number; deletions: number };
    };

/** The commit of the files an agent cut by its usage limit had not committed (spec 037). */
export const UNFINISHED = 'Unfinished work, saved by Pono at the usage limit';

/** Commits what the agent left uncommitted on its branch; false when there was nothing to save. */
export async function saveUnfinished(
  deps: ChangesDeps,
  input: { externalId: string; dir: string; branch: string },
): Promise<boolean> {
  const { externalId, dir, branch } = input;
  const saved = await deps.host.run(
    externalId,
    `cd ${dir} && [ "$(git branch --show-current)" = "${branch}" ] && git add -A && ! git diff --cached --quiet && git commit -q --no-verify -m "${UNFINISHED}" && echo unfinished-saved || true`,
    60_000,
  );
  return saved.stdout.includes('unfinished-saved');
}

/** Takes that commit off the branch again (its content was refused). */
export async function dropUnfinished(
  deps: ChangesDeps,
  input: { externalId: string; dir: string },
): Promise<void> {
  await deps.host.run(
    input.externalId,
    `cd ${input.dir} && [ "$(git log -1 --format=%s)" = "${UNFINISHED}" ] && git reset -q HEAD~1 || true`,
    60_000,
  );
}

/** Takes the agent's new commits back and checks them on Pono's own copy. Nothing is pushed here. */
export async function takeBack(
  deps: ChangesDeps,
  input: {
    externalId: string;
    mirror: string;
    dir: string;
    branch: string;
    base: string;
    knownSecrets?: readonly string[];
  },
): Promise<Delivery> {
  const { externalId, dir, branch, base } = input;
  const counted = await deps.host.run(
    externalId,
    `cd ${dir} && git rev-list --count ${base}..${branch} 2>/dev/null || echo 0`,
    60_000,
  );
  const commits = Number(counted.stdout.trim().split('\n').pop() ?? 0);
  if (!commits) return { state: 'nothing' };
  const made = await deps.host.run(
    externalId,
    `cd ${dir} && git bundle create -q ~/pono/out.bundle ${base}..${branch} && wc -c < ~/pono/out.bundle`,
    120_000,
  );
  const bytes = Number(made.stdout.trim().split('\n').pop() ?? 0);
  if (bytes > MAX_BUNDLE_BYTES)
    return { state: 'refused', refusals: [{ rule: 'size', bytes }], sha: '' };
  const parts: Buffer[] = [];
  for (let at = 0; at < bytes; at += DOWNLOAD_CHUNK) {
    const part = await deps.host.run(
      externalId,
      `tail -c +${at + 1} ~/pono/out.bundle | head -c ${DOWNLOAD_CHUNK} | base64 -w0`,
      120_000,
    );
    const piece = Buffer.from(part.stdout.trim(), 'base64');
    // A piece cut short would make a broken bundle: said plainly rather than as a git error.
    if (piece.length !== Math.min(DOWNLOAD_CHUNK, bytes - at))
      throw new AppError('download_incomplete', 502);
    parts.push(piece);
  }
  const file = join(tmpdir(), `pono-out-${randomBytes(6).toString('hex')}.bundle`);
  const waiting = `refs/pono/incoming/${branch}`;
  try {
    await writeFile(file, Buffer.concat(parts));
    await git(input.mirror, ['fetch', '-q', file, `+refs/heads/${branch}:${waiting}`]);
  } finally {
    await rm(file, { force: true });
  }
  // Checked on Pono's copy, against where the work started.
  const sha = (await git(input.mirror, ['rev-parse', waiting])).trim();
  // The agent merged staging into its branch (038): what it brought was checked before it reached
  // staging, so the branch is compared with staging instead of blamed for it.
  const met = await git(input.mirror, ['merge-base', STAGING, sha]).catch(() => '');
  const merged =
    met.trim() !== '' &&
    (await git(input.mirror, ['merge-base', '--is-ancestor', met.trim(), base]).then(
      () => false,
      () => true,
    ));
  const from = merged ? met.trim() : base;
  const paths = (await git(input.mirror, ['diff', '--name-only', `${from}..${sha}`]))
    .split('\n')
    .filter(Boolean);
  const diff = await git(input.mirror, ['diff', '-U0', '--no-color', `${from}..${sha}`]);
  const refusals = checkChanges({
    paths,
    diff,
    bytes,
    ...(input.knownSecrets ? { knownSecrets: input.knownSecrets } : {}),
  });
  if (refusals.length) return { state: 'refused', refusals, sha };
  const short = await git(input.mirror, ['diff', '--shortstat', `${from}..${sha}`]);
  const count = (word: RegExp) => Number(word.exec(short)?.[1] ?? 0);
  return {
    state: 'ready',
    sha,
    paths,
    commits,
    stats: {
      files: count(/(\d+) files? changed/),
      insertions: count(/(\d+) insertions?/),
      deletions: count(/(\d+) deletions?/),
    },
  };
}

/** Pushes the checked commit to the branch, with the one-hour token in a header. */
export async function pushChecked(
  deps: ChangesDeps,
  input: { mirror: string; fullName: string; token: string; branch: string; sha: string },
): Promise<void> {
  await git(
    input.mirror,
    ['push', '-q', deps.code.gitUrl(input.fullName), `${input.sha}:refs/heads/${input.branch}`],
    deps.code.gitAuthHeader(input.token),
  );
  await git(input.mirror, ['update-ref', `refs/heads/${input.branch}`, input.sha]);
}
