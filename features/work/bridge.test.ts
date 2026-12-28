import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BRIDGE_VERSION } from './works.ts';

const sh = (cmd: string, cwd: string) =>
  new Promise<void>((resolve, reject) =>
    execFile('bash', ['-c', cmd], { cwd }, (error) => (error ? reject(error) : resolve())),
  );
const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });

/** The real bridge, run locally with a temporary home and a stand-in agent (C1, C2). */
describe('the bridge sees commits and keeps no secret in its log', () => {
  const home = mkdtempSync(join(tmpdir(), 'pono-bridge-')).replace(/\\/g, '/');
  const work = `${home}/work/shop`;
  let bridge: ChildProcess;
  let port = 0;
  const entries: { type: string; sha?: string; text?: string }[] = [];
  let socket: WebSocket;

  beforeAll(async () => {
    mkdirSync(join(home, 'pono', 'node_modules', '.bin'), { recursive: true });
    // The stand-in agent echoes every request it gets.
    writeFileSync(
      join(home, 'pono', 'node_modules', '.bin', 'echo-agent.cjs'),
      "process.stdin.on('data', (d) => { for (const l of String(d).split('\\n').filter(Boolean)) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: JSON.parse(l).id, result: {} }) + '\\n'); });",
    );
    port = await freePort();
    bridge = spawn(process.execPath, [join(import.meta.dirname, 'bridge.cjs')], {
      env: {
        ...process.env,
        HOME: home,
        BRIDGE_KEY: 'k'.repeat(43),
        BRIDGE_PORT: String(port),
        NODE_PATH: join(import.meta.dirname, 'node_modules'),
      },
      stdio: 'ignore',
    });
    for (let i = 0; i < 50; i += 1) {
      const up = await fetch(`http://127.0.0.1:${port}/health`)
        .then((r) => r.ok)
        .catch(() => false);
      if (up) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    socket = new WebSocket(`ws://127.0.0.1:${port}/?key=${'k'.repeat(43)}&since=0`);
    socket.addEventListener('message', (e) => entries.push(JSON.parse(String(e.data))));
    await new Promise((r) => socket.addEventListener('open', r));
  }, 20_000);

  afterAll(async () => {
    socket?.close();
    // Windows keeps the folder busy until the bridge has really exited.
    await new Promise((resolve) => {
      bridge?.once('exit', resolve);
      bridge?.kill();
      setTimeout(resolve, 3000);
    });
    rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });

  const until = async (check: () => boolean) => {
    for (let i = 0; i < 100 && !check(); i += 1) await new Promise((r) => setTimeout(r, 100));
    return check();
  };

  it('writes a commit line with its sha and message (C1)', async () => {
    socket.send(
      JSON.stringify({
        type: 'start',
        adapter: 'echo-agent.cjs',
        env: { HOME: home, PATH: process.env.PATH },
        files: [
          { path: 'skills/a/SKILL.md', content: 'Été' },
          { path: 'skills/a/look/b.png', content: 'iVBORw0KGgoA/w==', encoding: 'base64' },
        ],
        cwd: work,
      }),
    );
    await until(() => entries.some((e) => e.type === 'started'));
    // The bridge says which one it is: Pono replaces another version (064).
    const health = await fetch(`http://127.0.0.1:${port}/health`);
    expect(await health.json()).toMatchObject({ version: BRIDGE_VERSION });
    // The files of a skill, its pictures byte for byte (055 C5).
    expect(readFileSync(`${home}/skills/a/SKILL.md`, 'utf8')).toBe('Été');
    expect(readFileSync(`${home}/skills/a/look/b.png`).toString('base64')).toBe('iVBORw0KGgoA/w==');
    await sh(
      'git init -q && git config user.name t && git config user.email t@t && echo hi > a.txt && git add . && git commit -qm "Add the home page"',
      work,
    );
    expect(await until(() => entries.some((e) => e.type === 'commit'))).toBe(true);
    const commit = entries.find((e) => e.type === 'commit')!;
    expect(commit.text).toBe('Add the home page');
    expect(commit.sha).toMatch(/^[0-9a-f]{40}$/);
  }, 20_000);

  it('never writes an authorization header of the agent tools (C2)', async () => {
    const secret = `pono-pass-${'s'.repeat(43)}`;
    socket.send(
      JSON.stringify({
        type: 'rpc',
        msg: {
          jsonrpc: '2.0',
          id: 7,
          method: 'session/new',
          params: {
            cwd: work,
            mcpServers: [
              {
                type: 'http',
                name: 'pono',
                url: 'https://relay.test/mcp',
                headers: [{ name: 'Authorization', value: `Bearer ${secret}` }],
              },
            ],
          },
        },
      }),
    );
    expect(await until(() => entries.some((e) => e.type === 'in'))).toBe(true);
    const log = readFileSync(join(home, 'pono', 'bridge.jsonl'), 'utf8');
    expect(log).toContain('[hidden]');
    expect(log).not.toContain(secret);
    expect(JSON.stringify(entries)).not.toContain(secret);
  }, 20_000);
});
