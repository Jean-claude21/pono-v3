import { createHmac, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { githubApp } from './app.ts';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

describe('GitHub App code host (C3)', () => {
  it('lists the files of a pull request, page after page, three at most (053: C7)', async () => {
    const file = (n: number, more = {}) => ({
      filename: `src/${n}.ts`,
      status: 'modified',
      additions: 2,
      deletions: 1,
      patch: '@@ -1 +1 @@',
      ...more,
    });
    const asked: string[] = [];
    const app = (total: number) =>
      githubApp({
        appId: '42',
        privateKey: pem,
        webhookSecret: 'w',
        fetch: async (url) => {
          asked.push(url);
          const page = Number(new URL(url).searchParams.get('page'));
          const left = Math.max(0, Math.min(100, total - (page - 1) * 100));
          return Response.json(
            Array.from({ length: left }, (_, i) =>
              page === 1 && i === 0
                ? file(0, { status: 'added', patch: 'x'.repeat(60_001) })
                : page === 1 && i === 1
                  ? file(1, { status: 'removed', patch: undefined })
                  : file(i),
            ),
          );
        },
      });
    const some = await app(3).files('t', 'me/shop', 7);
    expect(asked).toEqual([
      'https://api.github.com/repos/me/shop/pulls/7/files?per_page=100&page=1',
    ]);
    expect(some.more).toBe(false);
    expect(some.files).toEqual([
      { path: 'src/0.ts', state: 'added', added: 2, removed: 1, patch: null },
      { path: 'src/1.ts', state: 'removed', added: 2, removed: 1, patch: null },
      { path: 'src/2.ts', state: 'changed', added: 2, removed: 1, patch: '@@ -1 +1 @@' },
    ]);
    const many = await app(450).files('t', 'me/shop', 7);
    expect([many.files.length, many.more]).toEqual([300, true]);
  });

  it('reads issues and remarks of people, never of robots (049: C1, C3, C4)', async () => {
    const calls: { url: string; body: unknown }[] = [];
    const app = githubApp({
      appId: '42',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async (url, init) => {
        calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
        if (url.endsWith('/collaborators/ana/permission'))
          return Response.json({ permission: 'write' });
        if (url.endsWith('/collaborators/eve/permission'))
          return Response.json({ permission: 'read' });
        if (url.includes('/collaborators/')) return Response.json({}, { status: 404 });
        if (url.includes('/reviews/5/comments'))
          return Response.json([
            { path: 'a.ts', line: null, original_line: 9, body: 'rename' },
            { path: 'b.ts', line: 2, body: 'remove' },
          ]);
        if (url.endsWith('/installation')) return Response.json({ id: 1 });
        if (url.endsWith('/access_tokens')) return Response.json({ token: 't', expires_at: '' });
        return Response.json({});
      },
    });
    const ana = { login: 'ana', type: 'User' };
    const read = (event: string, body: object, sender: object = ana) =>
      app.arrival(
        JSON.stringify({ repository: { full_name: 'me/shop' }, sender, ...body }),
        new Headers({ 'x-github-event': event }),
      );
    const issue = { number: 7, title: 'Menu', body: null, html_url: 'https://h/7' };
    expect(read('issues', { action: 'opened', issue })).toEqual({
      kind: 'issue',
      action: 'opened',
      fullName: 'me/shop',
      number: 7,
      title: 'Menu',
      body: '',
      url: 'https://h/7',
      by: 'ana',
      label: null,
    });
    expect(read('issues', { action: 'labeled', issue, label: { name: 'pono' } })).toMatchObject({
      action: 'labelled',
      label: 'pono',
    });
    expect(read('issues', { action: 'edited', issue })).toBeNull();
    expect(
      read('issues', { action: 'opened', issue }, { login: 'b[bot]', type: 'Bot' }),
    ).toBeNull();
    const review = { id: 5, state: 'changes_requested', body: 'No', html_url: 'https://h/r5' };
    expect(
      read('pull_request_review', { action: 'submitted', review, pull_request: { number: 3 } }),
    ).toMatchObject({
      kind: 'remark',
      number: 3,
      review: 5,
      id: 'review:5',
      asks: true,
      by: 'ana',
    });
    const approved = { ...review, state: 'approved' };
    expect(
      read('pull_request_review', {
        action: 'submitted',
        review: approved,
        pull_request: { number: 3 },
      }),
    ).toMatchObject({ asks: false });
    const comment = { id: 8, body: '/pono blue', html_url: 'https://h/c8' };
    const onPull = { ...issue, number: 3, pull_request: {} };
    expect(read('issue_comment', { action: 'created', comment, issue: onPull })).toMatchObject({
      number: 3,
      review: null,
      asks: false,
      body: '/pono blue',
    });
    // Under an issue, people talk to each other.
    expect(read('issue_comment', { action: 'created', comment, issue })).toBeNull();
    expect(read('push', {})).toBeNull();

    const may = (login: string) => app.mayWrite('t', 'me/shop', login);
    expect([await may('ana'), await may('eve'), await may('nobody')]).toEqual([true, false, false]);
    expect(await app.reviewLines('t', 'me/shop', 3, 5)).toEqual([
      { path: 'a.ts', line: 9, body: 'rename' },
      { path: 'b.ts', line: 2, body: 'remove' },
    ]);
    calls.length = 0;
    await app.answerIssue('me/shop', 7, 'Done');
    // A token for that alone.
    expect(calls.find((c) => c.url.endsWith('/access_tokens'))!.body).toEqual({
      repositories: ['shop'],
      permissions: { issues: 'write', metadata: 'read' },
    });
    expect(calls.find((c) => c.url.endsWith('/issues/7/comments'))!.body).toEqual({ body: 'Done' });
  });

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

  it('keeps its own pull request text true at each delivery, never someone else’s (062: C5)', async () => {
    const sent: { method: string; url: string; body: unknown }[] = [];
    let body = 'First.\nChecked by Pono:\n- 1 commit(s)';
    const app = githubApp({
      appId: '1',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async (url, init) => {
        if ((init?.method ?? 'GET') === 'GET')
          return Response.json([{ number: 3, html_url: 'https://x/3', body }]);
        sent.push({
          method: init!.method!,
          url: String(url),
          body: JSON.parse(String(init!.body)),
        });
        return Response.json({});
      },
    });
    const next = 'Second.\nChecked by Pono:\n- 2 commit(s)';
    const deliver = () =>
      app.pullRequest('t', 'me/shop', { head: '001-a', base: 'staging', title: 't', body: next });
    expect(await deliver()).toMatchObject({ number: 3, created: false });
    expect(sent).toEqual([
      {
        method: 'PATCH',
        url: expect.stringContaining('/repos/me/shop/pulls/3'),
        body: { body: next },
      },
    ]);
    body = 'Written by a person';
    await deliver();
    expect(sent).toHaveLength(1);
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
    // Green or red, whoever watches a shared branch is told; a cancelled one says nothing (028).
    const ended = (conclusion: string) =>
      app.endedChecks(suite(conclusion), h(good, 'check_suite'));
    expect(ended('failure')).toMatchObject({ branch: '018-a', red: true });
    expect(ended('success')).toMatchObject({ branch: '018-a', red: false });
    expect(ended('cancelled')).toBeNull();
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

  it('tells a check the host refused to run from one that failed (050: C8)', async () => {
    const run = (id: number, name: string, notes: number) => ({
      id,
      name,
      status: 'completed',
      conclusion: 'failure',
      output: { annotations_count: notes },
    });
    const read = async (runs: unknown[]) => {
      const app = githubApp({
        appId: '1',
        privateKey: pem,
        webhookSecret: 'w',
        fetch: async (url) =>
          url.includes('/pulls/')
            ? Response.json({ head: { sha: 'abc' }, html_url: 'https://code.test/pr/3' })
            : url.includes('/check-runs/1/')
              ? Response.json([
                  {
                    message: 'The job was not started because recent account payments have failed.',
                  },
                ])
              : url.includes('/annotations')
                ? Response.json([{ message: 'Process completed with exit code 1.' }])
                : Response.json({ total_count: runs.length, check_runs: runs }),
      });
      return app.checks('t', 'me/shop', 3);
    };
    expect(await read([run(1, 'checks', 1)])).toMatchObject({ state: 'not_started', failed: [] });
    expect(await read([run(1, 'checks', 1), run(2, 'tests', 1)])).toMatchObject({
      state: 'failure',
      failed: ['tests'],
    });
    expect(await read([run(3, 'checks', 0)])).toMatchObject({ failed: ['checks'] });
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

  it('reads what staging adds, and brings that exact commit to main once (026: C1, C4, C10)', async () => {
    const calls: { path: string; method: string; body: unknown }[] = [];
    let ahead = 2;
    let merge = 200;
    const app = githubApp({
      appId: '1',
      privateKey: pem,
      webhookSecret: 'w',
      fetch: async (url, init) => {
        const path = url.replace('https://api.github.com/repos/me/shop', '');
        const method = init?.method ?? 'GET';
        calls.push({ path, method, body: init?.body ? JSON.parse(String(init.body)) : null });
        if (path === '/commits/staging') return Response.json({ sha: 'abc' });
        if (path === '/commits/main') return Response.json({ sha: 'merged' });
        if (path.startsWith('/compare/main...abc'))
          return Response.json({
            ahead_by: ahead,
            files: [
              {
                filename: 'migrations/0002_x.sql',
                status: 'added',
                patch: '@@ -0,0 +1,2 @@\n+drop table t;\n+select 1;',
              },
              { filename: 'migrations/big.sql', status: 'added' },
              { filename: 'src/a.ts', status: 'modified', patch: '+x' },
            ],
          });
        if (path.startsWith('/commits/abc/check-runs'))
          return Response.json({
            check_runs: [
              // Cancelled by the merge itself: the run that ended is the one that counts.
              { name: 'checks', status: 'completed', conclusion: 'cancelled' },
              { name: 'checks', status: 'completed', conclusion: 'success' },
              { name: 'lint', status: 'completed', conclusion: 'failure' },
            ],
          });
        if (path.startsWith('/pulls?')) return Response.json([]);
        if (path === '/pulls')
          return Response.json({ number: 9, html_url: 'https://x/9' }, { status: 201 });
        if (path === '/pulls/9/merge') {
          if (merge === 200) ahead = 0;
          return Response.json({}, { status: merge });
        }
        return Response.json({}, { status: 500 });
      },
    });
    expect(await app.ahead('t', 'me/shop')).toEqual({
      commit: 'abc',
      commits: 2,
      checks: 'failure',
      failed: ['lint'],
      migrations: [
        { path: 'migrations/0002_x.sql', sql: 'drop table t;\nselect 1;' },
        { path: 'migrations/big.sql', sql: null },
      ],
      unstarted: [],
      whole: true,
    });
    const input = { commit: 'abc', title: 'Online', body: 'b' };
    merge = 409;
    await expect(app.promote('t', 'me/shop', input)).rejects.toMatchObject({
      code: 'release_moved',
    });
    merge = 200;
    expect(await app.promote('t', 'me/shop', input)).toEqual({ commit: 'merged' });
    expect(calls.filter((c) => c.method === 'PUT').at(-1)!.body).toEqual({
      merge_method: 'merge',
      sha: 'abc',
    });
    const merges = calls.filter((c) => c.method === 'PUT').length;
    await app.promote('t', 'me/shop', input);
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(merges);
  });
});
