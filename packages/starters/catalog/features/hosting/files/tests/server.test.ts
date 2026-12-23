import { execSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** A free port of this machine. */
const freePort = () =>
  new Promise<number>((resolve) => {
    const probe = createServer().listen(0, () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });

describe('the application as it is served once released', () => {
  let site = '';
  let server: ReturnType<typeof spawn>;
  beforeAll(async () => {
    if (!existsSync('dist/server/server.js')) execSync('npm run build', { stdio: 'pipe' });
    const port = await freePort();
    site = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['server.mjs'], {
      env: { ...process.env, PORT: String(port), APP_STAGE: 'staging' },
    });
    for (let i = 0; i < 50; i += 1) {
      if (await fetch(site).catch(() => null)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('the server does not answer');
  }, 120_000);
  afterAll(() => void server?.kill());

  it('answers the home page, kept out of the search engines', async () => {
    const home = await fetch(site);
    expect(home.status).toBe(200);
    expect(home.headers.get('content-type')).toContain('text/html');
    expect(home.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('serves the built files, kept by the browser', async () => {
    const asset = /\/assets\/[^"']+/.exec(await (await fetch(site)).text())![0];
    const file = await fetch(site + asset);
    expect(file.status).toBe(200);
    expect(file.headers.get('cache-control')).toContain('immutable');
  });

  it('never serves a file outside the built ones', async () => {
    for (const path of ['/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/package.json', '/server.mjs']) {
      const answer = await fetch(site + path);
      expect(await answer.text(), path).not.toContain('"dependencies"');
      expect(answer.status, path).toBe(404);
    }
  });

  it('says 404 for a page that does not exist', async () => {
    expect((await fetch(`${site}/no-such-page`)).status).toBe(404);
  });
});
