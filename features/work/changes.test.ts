import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  dropUnfinished,
  namesIn,
  pushChecked,
  refreshMirror,
  saveUnfinished,
  sendCode,
  takeBack,
  UNFINISHED,
} from './changes.ts';
import { nextBranch } from './git.ts';
import type { CodeHost, SandboxHost } from './ports.ts';

const sh = (cmd: string, env: Record<string, string> = {}) =>
  new Promise<{ exitCode: number; stdout: string; stderr: string }>((resolve) => {
    execFile(
      'bash',
      ['-c', cmd],
      { env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) =>
        resolve({ exitCode: error ? 1 : 0, stdout: String(stdout), stderr: String(stderr) }),
    );
  });

/** Real git everywhere: a local "remote", Pono's mirror, and a sandbox that is a temp HOME. */
describe('mirror, bundles, checks and push with real git (C4)', () => {
  let root: string;
  let remote: string;
  let deps: { mirrorsDir: string; code: CodeHost; host: SandboxHost };
  const headers: string[] = [];

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'pono-git-'));
    remote = join(root, 'remote.git').replace(/\\/g, '/');
    const seed = join(root, 'seed').replace(/\\/g, '/');
    await sh(
      `git init -q --bare "${remote}" && git init -q "${seed}" && cd "${seed}" && git config user.name t && git config user.email t@t && echo hi > README.md && git add . && git commit -qm first && git branch -M main && git push -q "${remote}" main && git checkout -qb staging && echo s > s.txt && git add . && git commit -qm staging && git push -q "${remote}" staging`,
    );
    const home = join(root, 'sandbox-home').replace(/\\/g, '/');
    await sh(`mkdir -p "${home}/pono"`);
    deps = {
      mirrorsDir: join(root, 'mirrors'),
      code: {
        repositoryToken: async () => ({ token: 't', expiresAt: new Date() }),
        revoke: async () => undefined,
        gitUrl: () => remote,
        gitAuthHeader: (token) => {
          headers.push(token);
          return 'X-Pono-Test: 1';
        },
        pullRequest: async () => ({ number: 1, url: 'u', created: true }),
        verifyWebhook: () => true,
        closedPullRequest: () => null,
        failedChecks: () => null,
        merge: async () => ({ merged: true as const }),
        checks: async () => ({ state: 'none' as const, url: null }),
        files: async () => ({ files: [], more: false }),
      },
      host: {
        base: { home, path: '' },
        run: (_id: string, command: string) => sh(command, { HOME: home }),
      } as unknown as SandboxHost,
    };
  });
  // Git may still hold files a moment after the last command (ENOTEMPTY seen in CI): retry, and
  // give the hook time under load.
  afterAll(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }, 60_000);

  const inSandbox = (cmd: string) =>
    sh(`cd "${deps.host.base.home}/work/shop" && ${cmd}`, { HOME: deps.host.base.home });

  it('sends the code, takes the commits back, checks them and pushes them', async () => {
    const mirror = await refreshMirror(deps, 'me/shop', 'one-hour-token');
    expect(headers).toEqual(['one-hour-token']);
    const branch = nextBranch(await namesIn(mirror), 'Ajoute la page contact');
    expect(branch).toBe('001-ajoute-page-contact');
    const dir = `${deps.host.base.home}/work/shop`;
    const base = await sendCode(deps, { externalId: 'box', mirror, dir, branch });
    expect((await inSandbox('ls')).stdout).toContain('s.txt'); // from staging
    expect(await takeBack(deps, { externalId: 'box', mirror, dir, branch, base })).toEqual({
      state: 'nothing',
    });

    await inSandbox('echo contact > contact.html && git add . && git commit -qm contact');
    const back = await takeBack(deps, { externalId: 'box', mirror, dir, branch, base });
    expect(back).toMatchObject({ state: 'ready', paths: ['contact.html'], commits: 1 });
    if (back.state !== 'ready') throw new Error('not ready');
    await pushChecked(deps, { mirror, fullName: 'me/shop', token: 't2', branch, sha: back.sha });
    expect((await sh(`git -C "${remote}" rev-parse ${branch}`)).stdout.trim()).toBe(back.sha);

    // Continue on the same branch: starts from what was pushed; uncommitted leftovers are dropped.
    await inSandbox('echo junk > junk.txt');
    const again = await sendCode(deps, {
      externalId: 'box',
      mirror: await refreshMirror(deps, 'me/shop', 't3'),
      dir,
      branch,
    });
    expect(again).toBe(back.sha);
    expect((await inSandbox('ls')).stdout).not.toContain('junk.txt');

    // A CI file and a secret: refused, nothing pushed.
    await inSandbox(
      `mkdir -p .gitea/workflows && echo x > .gitea/workflows/ci.yml && echo "pono-pass-${'a'.repeat(43)}" > leak.txt && git add . && git commit -qm bad`,
    );
    const bad = await takeBack(deps, {
      externalId: 'box',
      mirror,
      dir,
      branch,
      base: again,
      knownSecrets: [],
    });
    expect(bad.state).toBe('refused');
    if (bad.state !== 'refused') throw new Error('not refused');
    expect(bad.refusals).toEqual([
      { rule: 'ci', path: '.gitea/workflows/ci.yml' },
      { rule: 'secret', path: 'leak.txt', kind: 'pono_pass' },
    ]);
    expect((await sh(`git -C "${remote}" rev-parse ${branch}`)).stdout.trim()).toBe(back.sha);

    // A refused delivery is started again from what was pushed.
    const reset = await sendCode(deps, { externalId: 'box', mirror, dir, branch });
    expect(reset).toBe(back.sha);
    expect((await inSandbox('ls')).stdout).not.toContain('leak.txt');

    // A delivery that failed (018b): the next work keeps the commits waiting in the sandbox, and
    // its base is where they started, so they are all taken back.
    await inSandbox('echo photo > photo.jpg && git add . && git commit -qm photo');
    const kept = await sendCode(deps, {
      externalId: 'box',
      mirror,
      dir,
      branch,
      keepUndelivered: true,
    });
    expect(kept).toBe(back.sha);
    expect((await inSandbox('ls')).stdout).toContain('photo.jpg');
    const all = await takeBack(deps, { externalId: 'box', mirror, dir, branch, base: kept });
    expect(all).toMatchObject({ state: 'ready', paths: ['photo.jpg'], commits: 1 });
  }, 60_000);

  it('saves what an agent cut by its limit had not committed, without a secret (037: C6)', async () => {
    const mirror = await refreshMirror(deps, 'me/shop', 't');
    const dir = `${deps.host.base.home}/work/shop`;
    const branch = '037-cut';
    const base = await sendCode(deps, { externalId: 'box', mirror, dir, branch });
    const input = { externalId: 'box', mirror, dir, branch, base };
    expect(await saveUnfinished(deps, input)).toBe(false);

    await inSandbox('echo done > done.html && git add . && git commit -qm done');
    await inSandbox('echo half > half.html');
    expect(await saveUnfinished(deps, input)).toBe(true);
    expect(await takeBack(deps, input)).toMatchObject({
      state: 'ready',
      paths: ['done.html', 'half.html'],
      commits: 2,
    });
    expect((await inSandbox('git log -1 --format=%s')).stdout.trim()).toBe(UNFINISHED);

    // What may not leave takes only the unfinished commit away, never the agent's own.
    await inSandbox('git reset -q --hard HEAD~1');
    await inSandbox(`echo "pono-pass-${'a'.repeat(43)}" > leak.txt`);
    expect(await saveUnfinished(deps, input)).toBe(true);
    expect((await takeBack(deps, input)).state).toBe('refused');
    await dropUnfinished(deps, input);
    expect(await takeBack(deps, input)).toMatchObject({
      state: 'ready',
      paths: ['done.html'],
      commits: 1,
    });
    // Without an unfinished commit on top, nothing is taken off.
    await dropUnfinished(deps, input);
    expect((await inSandbox('git log -1 --format=%s')).stdout.trim()).toBe('done');
  }, 60_000);

  it('a branch that merged staging is judged on its own changes (038: C5)', async () => {
    const dir = `${deps.host.base.home}/work/shop`;
    const branch = '038-late';
    let mirror = await refreshMirror(deps, 'me/shop', 't');
    const base = await sendCode(deps, { externalId: 'box', mirror, dir, branch });
    await inSandbox('echo late > s.txt && git commit -qam late');
    // Meanwhile the person changes a CI file on staging, and the same line.
    const seed = join(root, 'seed').replace(/\\/g, '/');
    await sh(
      `cd "${seed}" && git checkout -q staging && mkdir -p .gitea/workflows && echo ci > .gitea/workflows/ci.yml && echo theirs > s.txt && git add . && git commit -qm theirs && git push -q "${remote}" staging`,
    );
    mirror = await refreshMirror(deps, 'me/shop', 't');
    const first = await takeBack(deps, { externalId: 'box', mirror, dir, branch, base });
    if (first.state !== 'ready') throw new Error('not ready');
    await pushChecked(deps, { mirror, fullName: 'me/shop', token: 't', branch, sha: first.sha });
    // The agent brings staging in, as Pono asks after a conflict.
    const again = await sendCode(deps, { externalId: 'box', mirror, dir, branch });
    await inSandbox(
      '(git merge -q origin/staging || true) && printf "theirs\\nlate\\n" > s.txt && git add . && git commit -qm merge',
    );
    const back = await takeBack(deps, { externalId: 'box', mirror, dir, branch, base: again });
    expect(back).toMatchObject({ state: 'ready', paths: ['s.txt'] });
  }, 60_000);
});
