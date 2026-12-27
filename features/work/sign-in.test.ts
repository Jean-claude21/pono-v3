import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AgentSignIn, SandboxHost } from './ports.ts';
import { beginSignIn, finishSignIn, linkIn, signInState, signOut } from './sign-in.ts';

/** A program that behaves as the real one does: a link, a code asked on its input, a file kept. */
const PROGRAM = `#!/bin/sh
case "$2" in
  login) echo "If the browser didn't open, visit:"; echo "https://agent.test/authorize?state=abc"
    printf 'Paste code here > '; read -r code
    [ "$code" = "good-code#state" ] && { echo secret-credential > "$HOME/credential"; exit 0; }
    echo "bad code $code"; exit 1;;
  status) if [ -f "$HOME/credential" ]; then echo '{"in":true}'; else echo '{"in":false}'; fi;;
  logout) rm -f "$HOME/credential";;
esac
`;

const signIn: AgentSignIn = {
  program: '~/tools/agent-*/agent',
  start: ['auth', 'login'],
  status: ['auth', 'status'],
  end: ['auth', 'logout'],
  linkHosts: ['agent.test'],
  network: ['api.agent.test'],
  readStatus: (stdout) => ({ signedIn: stdout.includes('"in":true'), endsAt: null }),
  readRefusal: () => null,
  readUsage: () => [],
  environment: () => ({}),
};

let home: string;
const said: string[] = [];
/** Runs the commands for real, in a home of its own: only `run` is used here. */
const host = {
  run: (_id: string, command: string) =>
    new Promise((resolve) => {
      execFile(
        'sh',
        ['-c', command],
        { env: { ...process.env, HOME: home } },
        (error, stdout, stderr) => {
          said.push(stdout, stderr);
          resolve({ exitCode: error ? 1 : 0, stdout, stderr });
        },
      );
    }),
} as unknown as SandboxHost;

/** The commands are written for the sandbox (Linux): `mkfifo` and `setsid` do not exist elsewhere. */
describe.runIf(process.platform === 'linux')('the sign-in inside the sandbox (063)', () => {
  beforeEach(async () => {
    said.length = 0;
    home = await mkdtemp(join(tmpdir(), 'pono-sign-in-'));
    await mkdir(join(home, 'tools/agent-x64'), { recursive: true });
    await writeFile(join(home, 'tools/agent-x64/agent'), PROGRAM);
    await chmod(join(home, 'tools/agent-x64/agent'), 0o755);
  });
  afterEach(() => rm(home, { recursive: true, force: true }));

  it('hands over the link, takes the code, and never says the credential', async () => {
    expect(await signInState(host, 'box', signIn)).toEqual({ signedIn: false, endsAt: null });
    expect(await beginSignIn(host, 'box', signIn)).toEqual({
      url: 'https://agent.test/authorize?state=abc',
    });
    expect(await finishSignIn(host, 'box', signIn, ' good-code#state ')).toEqual({
      signedIn: true,
      endsAt: null,
    });
    expect(said.join('')).not.toContain('secret-credential');
    // Nothing of the attempt is left, the code least of all.
    expect(await readdir(join(home, '.pono'))).toEqual([]);
  });

  it('refuses a wrong code, without repeating it, and lets the person start again', async () => {
    await beginSignIn(host, 'box', signIn);
    await expect(finishSignIn(host, 'box', signIn, 'wrong-code')).rejects.toMatchObject({
      code: 'sign_in_refused',
    });
    expect(said.join('')).not.toContain('wrong-code');
    await beginSignIn(host, 'box', signIn);
    expect((await finishSignIn(host, 'box', signIn, 'good-code#state')).signedIn).toBe(true);
  });

  it('a second start replaces the first one', async () => {
    await beginSignIn(host, 'box', signIn);
    await beginSignIn(host, 'box', signIn);
    expect((await finishSignIn(host, 'box', signIn, 'good-code#state')).signedIn).toBe(true);
  });

  it('says that no sign-in is waiting', async () => {
    await expect(finishSignIn(host, 'box', signIn, 'good-code#state')).rejects.toMatchObject({
      code: 'sign_in_expired',
    });
  });

  it('signs out', async () => {
    await beginSignIn(host, 'box', signIn);
    await finishSignIn(host, 'box', signIn, 'good-code#state');
    await signOut(host, 'box', signIn);
    expect((await signInState(host, 'box', signIn)).signedIn).toBe(false);
  });
});

describe('what enters and leaves the sign-in (063)', () => {
  const never = {
    run: () => Promise.reject(new Error('must not run')),
  } as unknown as SandboxHost;

  it('refuses a code that could be read as a command, before anything runs', async () => {
    for (const code of ["x'; rm -rf ~ #", '$(id)aaaaaaa', 'short', 'two\nlines-here', ''])
      await expect(finishSignIn(never, 'box', signIn, code)).rejects.toMatchObject({
        code: 'sign_in_code_invalid',
      });
  });

  it('only gives a link of the provider', () => {
    expect(linkIn('see https://evil.test/a then https://agent.test/b', ['agent.test'])).toBe(
      'https://agent.test/b',
    );
    expect(linkIn('https://agent.test.evil.test/', ['agent.test'])).toBeNull();
    expect(linkIn('nothing', ['agent.test'])).toBeNull();
  });
});
