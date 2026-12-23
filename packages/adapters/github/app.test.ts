import { createHmac, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { githubApp } from './app.ts';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

describe('GitHub App code host (C3)', () => {
  it('asks a token for one repository with explicit permissions, and revokes it', async () => {
    const calls: { url: string; method: string; auth: string; body: unknown }[] = [];
    const app = githubApp({
      appId: '42',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async (url, init) => {
        calls.push({
          url,
          method: init?.method ?? 'GET',
          auth: String((init?.headers as Record<string, string>).authorization),
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        if (url.endsWith('/installation')) return Response.json({ id: 7 });
        if (url.endsWith('/access_tokens'))
          return Response.json(
            { token: 'ghs_x', expires_at: '2027-01-01T01:00:00Z' },
            { status: 201 },
          );
        return new Response(null, { status: 204 });
      },
    });
    expect(await app.repositoryToken('me/shop')).toEqual({
      token: 'ghs_x',
      expiresAt: new Date('2027-01-01T01:00:00Z'),
    });
    expect(calls[0]!.url).toBe('https://api.github.com/repos/me/shop/installation');
    expect(calls[0]!.auth).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    const jwt = JSON.parse(Buffer.from(calls[0]!.auth.split('.')[1]!, 'base64url').toString());
    expect(jwt.iss).toBe('42');
    expect(jwt.exp - jwt.iat).toBeLessThanOrEqual(600);
    expect(calls[1]!.body).toEqual({
      repositories: ['shop'],
      permissions: {
        contents: 'write',
        pull_requests: 'write',
        metadata: 'read',
        checks: 'read',
        statuses: 'read',
      },
    });
    await app.revoke('ghs_x');
    expect(calls[2]).toMatchObject({
      url: 'https://api.github.com/installation/token',
      method: 'DELETE',
      auth: 'Bearer ghs_x',
    });
  });

  it('keeps the token out of the address and of errors', async () => {
    const app = githubApp({
      appId: '1',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async () => Response.json({ message: 'Bad credentials ghs_secret' }, { status: 401 }),
    });
    expect(app.gitUrl('me/shop')).toBe('https://github.com/me/shop.git');
    expect(app.gitAuthHeader('ghs_secret')).toMatch(/^AUTHORIZATION: basic /);
    const error = await app
      .pullRequest('ghs_secret', 'me/shop', {
        head: '001-a',
        base: 'staging',
        title: 't',
        body: 'b',
      })
      .catch((e: Error) => e);
    expect(String((error as Error).message)).not.toContain('ghs_secret');
  });

  it('finds the open pull request or opens one', async () => {
    let open: unknown[] = [];
    const app = githubApp({
      appId: '1',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async (url, init) =>
        (init?.method ?? 'GET') === 'GET'
          ? Response.json(open)
          : Response.json({ number: 3, html_url: 'https://x/3' }, { status: 201 }),
    });
    expect(
      await app.pullRequest('t', 'me/shop', {
        head: '001-a',
        base: 'staging',
        title: 't',
        body: 'b',
      }),
    ).toEqual({ number: 3, url: 'https://x/3', created: true });
    open = [{ number: 3, html_url: 'https://x/3' }];
    expect(
      await app.pullRequest('t', 'me/shop', {
        head: '001-a',
        base: 'staging',
        title: 't',
        body: 'b',
      }),
    ).toEqual({ number: 3, url: 'https://x/3', created: false });
  });

  it('verifies webhook signatures', () => {
    const app = githubApp({ appId: '1', privateKey: pem, webhookSecret: 'secret' });
    const body = '{"action":"closed"}';
    const good = `sha256=${createHmac('sha256', 'secret').update(body).digest('hex')}`;
    const h = (sig: string | null, event = 'pull_request') =>
      new Headers({ ...(sig ? { 'x-hub-signature-256': sig } : {}), 'x-github-event': event });
    expect(app.verifyWebhook(body, h(good))).toBe(true);
    expect(app.verifyWebhook(body + ' ', h(good))).toBe(false);
    expect(app.verifyWebhook(body, h('sha256=00'))).toBe(false);
    expect(app.verifyWebhook(body, h(null))).toBe(false);
    const closed = JSON.stringify({
      action: 'closed',
      repository: { full_name: 'me/shop' },
      pull_request: { head: { ref: '008-a' } },
    });
    expect(app.closedPullRequest(closed, h(good))).toEqual({
      fullName: 'me/shop',
      branch: '008-a',
      merged: false,
    });
    const merged = JSON.stringify({
      action: 'closed',
      repository: { full_name: 'me/shop' },
      pull_request: { merged: true, head: { ref: '008-a' } },
    });
    expect(app.closedPullRequest(merged, h(good))?.merged).toBe(true);
    expect(app.closedPullRequest(closed, h(good, 'push'))).toBeNull();
    expect(app.closedPullRequest(JSON.stringify({ action: 'opened' }), h(good))).toBeNull();
    // Spec 018: a check suite that ended red on a branch.
    const suite = (conclusion: string, action = 'completed') =>
      JSON.stringify({
        action,
        repository: { full_name: 'me/shop' },
        check_suite: { head_branch: '018-a', conclusion, pull_requests: [{ number: 4 }] },
      });
    expect(app.failedChecks(suite('failure'), h(good, 'check_suite'))).toEqual({
      fullName: 'me/shop',
      branch: '018-a',
      prNumber: 4,
    });
    expect(app.failedChecks(suite('success'), h(good, 'check_suite'))).toBeNull();
    expect(app.failedChecks(suite('failure', 'requested'), h(good, 'check_suite'))).toBeNull();
    expect(app.failedChecks(suite('failure'), h(good))).toBeNull();
  });

  it('merges a pull request, and says why the host refused', async () => {
    // The refusal is followed by a read of the pull request, which says why.
    const statuses = [200, 405, 200, 409];
    const app = githubApp({
      appId: '1',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async () => Response.json({ message: 'x' }, { status: statuses.shift()! }),
    });
    expect(await app.merge('t', 'me/shop', 3)).toEqual({ merged: true });
    expect(await app.merge('t', 'me/shop', 3)).toEqual({ merged: false, reason: 'not_mergeable' });
    expect(await app.merge('t', 'me/shop', 3)).toEqual({ merged: false, reason: 'conflict' });
  });

  it('tells a conflict with the base from a rule of the host (038: C5)', async () => {
    const app = githubApp({
      appId: '1',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async (_url, init) =>
        init?.method === 'PUT'
          ? Response.json({ message: 'Pull Request is not mergeable' }, { status: 405 })
          : Response.json({ mergeable: false, mergeable_state: 'dirty' }),
    });
    expect(await app.merge('t', 'me/shop', 3)).toEqual({ merged: false, reason: 'conflict' });
  });

  it('reads the checks of a pull request: none, pending, green, red (010: C6)', async () => {
    const cases: [unknown[], string][] = [
      [[], 'none'],
      [[{ status: 'in_progress', conclusion: null }], 'pending'],
      [
        [
          { status: 'completed', conclusion: 'success' },
          { status: 'completed', conclusion: 'skipped' },
        ],
        'success',
      ],
      [
        [
          { status: 'completed', conclusion: 'success' },
          { status: 'completed', conclusion: 'failure' },
        ],
        'failure',
      ],
    ];
    for (const [runs, state] of cases) {
      const app = githubApp({
        appId: '1',
        privateKey: pem,
        webhookSecret: 'w',
        fetch: async (url) =>
          url.includes('/pulls/')
            ? Response.json({ head: { sha: 'abc' }, html_url: 'https://code.test/pr/3' })
            : Response.json({ total_count: runs.length, check_runs: runs }),
      });
      const checks = await app.checks('t', 'me/shop', 3);
      expect(checks.state, state).toBe(state);
      expect(checks.url).toBe(state === 'none' ? null : 'https://code.test/pr/3/checks');
    }
  });

  it('puts a reading key on one repository with a token for that alone, then takes it off (025)', async () => {
    const calls: { url: string; method: string; body: unknown }[] = [];
    let gone = false;
    const app = githubApp({
      appId: '42',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async (url, init) => {
        const method = init?.method ?? 'GET';
        calls.push({
          url: url.replace('https://api.github.com', ''),
          method,
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        if (url.endsWith('/me/shop/installation')) return Response.json({ id: 7 });
        if (url.endsWith('/access_tokens'))
          return Response.json({ token: 'ghs_a', expires_at: '2027-01-01T01:00:00Z' });
        if (url.endsWith('/keys')) return Response.json({ id: 55 }, { status: 201 });
        if (url.endsWith('/keys/55') && gone)
          return Response.json({ message: 'Not Found' }, { status: 404 });
        return new Response(null, { status: 204 });
      },
    });
    expect(await app.addReadKey('me/shop', 'Pono', 'ssh-ed25519 AAAA')).toBe('55');
    expect(calls[1]!.body).toEqual({
      repositories: ['shop'],
      permissions: { administration: 'write', metadata: 'read' },
    });
    expect(calls[2]).toEqual({
      url: '/repos/me/shop/keys',
      method: 'POST',
      body: { title: 'Pono', key: 'ssh-ed25519 AAAA', read_only: true },
    });
    // The token that can write keys never outlives the call.
    expect(calls[3]).toMatchObject({ url: '/installation/token', method: 'DELETE' });
    await app.removeReadKey('me/shop', '55');
    gone = true;
    await app.removeReadKey('me/shop', '55');
    expect(calls.filter((c) => c.url === '/installation/token')).toHaveLength(3);
  });
});
