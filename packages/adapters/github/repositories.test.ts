import { describe, expect, it } from 'vitest';
import { CHECKS_PATH, checksWorkflow } from './checks.ts';
import { githubRepositories } from './repositories.ts';

const CHECKS_WORKFLOW = checksWorkflow();

describe('starting files on a fresh repository', () => {
  it('asks again while the new repository is not consistent yet', async () => {
    const seen: string[] = [];
    let refReads = 0;
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    const repos = githubRepositories({
      pause: async () => {},
      fetch: async (url, init) => {
        const path = new URL(url).pathname;
        const method = init?.method ?? 'GET';
        seen.push(`${method} ${path}`);
        if (method === 'GET' && path.endsWith('/contents/README.md')) return json(404, {});
        if (method === 'PUT') return json(201, {});
        if (path.endsWith('/git/ref/heads/main')) {
          refReads += 1;
          return refReads < 3
            ? json(409, { message: 'Git Repository is empty.' })
            : json(200, { object: { sha: 'c1' } });
        }
        if (path.endsWith('/git/commits/c1')) return json(200, { tree: { sha: 't1' } });
        if (path.endsWith('/git/trees')) return json(201, { sha: 't2' });
        if (path.endsWith('/git/commits')) return json(201, { sha: 'c2' });
        if (method === 'PATCH') return json(200, {});
        return json(500, {});
      },
    });
    await repos.seed('t', 'ada/shop', [
      { path: 'README.md', content: '# Shop' },
      { path: 'brief.md', content: 'Idea' },
    ]);
    expect(refReads).toBe(3);
    expect(seen.at(-1)).toBe('PATCH /repos/ada/shop/git/refs/heads/main');
  });
});

describe('the project checks (013d)', () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const encoded = Buffer.from(CHECKS_WORKFLOW).toString('base64');

  function host(read: Response, write: Response) {
    const puts: Record<string, unknown>[] = [];
    const repos = githubRepositories({
      pause: async () => {},
      fetch: async (_url, init) => {
        if ((init?.method ?? 'GET') === 'GET') return read.clone();
        puts.push(JSON.parse(String(init?.body)));
        return write.clone();
      },
    });
    return { repos, puts };
  }

  it('writes the file when missing', async () => {
    const { repos, puts } = host(json(404, {}), json(201, {}));
    expect(await repos.pipeline('t', 'ada/shop', 'main')).toBe('installed');
    expect(puts).toEqual([{ message: 'Add the project checks', branch: 'main', content: encoded }]);
  });

  it('writes nothing when the same file is there, replaces a different one (C5)', async () => {
    const same = host(
      json(200, { sha: 's1', content: `${encoded.slice(0, 8)}\n${encoded.slice(8)}` }),
      json(500, {}),
    );
    expect(await same.repos.pipeline('t', 'ada/shop', 'main')).toBe('installed');
    expect(same.puts).toEqual([]);
    const other = host(json(200, { sha: 's1', content: 'b2xk' }), json(200, {}));
    expect(await other.repos.pipeline('t', 'ada/shop', 'main')).toBe('installed');
    expect(other.puts[0]).toMatchObject({ sha: 's1', content: encoded });
  });

  it('is unavailable when the host refuses pipeline files (C4)', async () => {
    const { repos } = host(
      json(404, {}),
      json(403, { message: 'refusing to allow a GitHub App to create or update workflow' }),
    );
    expect(await repos.pipeline('t', 'ada/shop', 'main')).toBe('unavailable');
  });
});

describe('the generic checks file (013d C2, C3)', () => {
  it('runs on pull requests to staging and main, reads only, skips the default test', () => {
    expect(CHECKS_PATH).toBe('.github/workflows/checks.yml');
    expect(CHECKS_WORKFLOW).toContain('pull_request:\n    branches: [staging, main]');
    expect(CHECKS_WORKFLOW).toContain('permissions:\n  contents: read');
    expect(CHECKS_WORKFLOW).toContain('for script in lint typecheck build test');
    expect(CHECKS_WORKFLOW).toContain('no test specified');
    expect(CHECKS_WORKFLOW).not.toMatch(/secrets\./);
    // 023b: a real Postgres for the project's database tests.
    expect(CHECKS_WORKFLOW).toContain('image: postgres:17');
    expect(CHECKS_WORKFLOW).toContain(
      'TEST_DATABASE_URL: postgres://postgres:postgres@localhost:5432/postgres',
    );
  });

  it('follows the level of the tests, and builds the code in all three (050: C3)', () => {
    const jobs = (level: 'off' | 'warn' | 'block') =>
      [...checksWorkflow(level).matchAll(/^ {2}(\w+):\n {4}runs-on|for script in ([^;]+);/gm)].map(
        (m) => m[1] ?? m[2],
      );
    expect(jobs('block')).toEqual(['checks', 'lint typecheck build test']);
    expect(jobs('warn')).toEqual(['checks', 'lint typecheck build', 'tests', 'test']);
    expect(jobs('off')).toEqual(['checks', 'lint typecheck build']);
  });
});

describe('importing an existing repository (022)', () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  function host(routes: Record<string, Response>) {
    const seen: string[] = [];
    const bodies: Record<string, unknown>[] = [];
    const repos = githubRepositories({
      pause: async () => {},
      fetch: async (url, init) => {
        const u = new URL(url);
        const key = `${init?.method ?? 'GET'} ${u.pathname}`;
        seen.push(key);
        if (init?.body) bodies.push(JSON.parse(String(init.body)));
        return (routes[key] ?? json(500, {})).clone();
      },
    });
    return { repos, seen, bodies };
  }

  it('lists only the repositories one administers, archived ones left out (C1)', async () => {
    const { repos } = host({
      'GET /user/repos': json(200, [
        {
          full_name: 'ada/a',
          description: null,
          private: true,
          html_url: 'h/a',
          permissions: { admin: true },
        },
        {
          full_name: 'org/b',
          description: 'B',
          private: false,
          html_url: 'h/b',
          permissions: { admin: false },
        },
        {
          full_name: 'ada/c',
          description: 'C',
          private: false,
          html_url: 'h/c',
          archived: true,
          permissions: { admin: true },
        },
      ]),
    });
    expect(await repos.importable('t')).toEqual([
      { fullName: 'ada/a', description: '', private: true, url: 'h/a' },
    ]);
  });

  it('creates main from the default branch when missing, and nothing else (C3)', async () => {
    const { repos, seen, bodies } = host({
      'GET /repos/ada/old': json(200, {
        full_name: 'ada/old',
        html_url: 'h/old',
        description: 'Old',
        default_branch: 'master',
        permissions: { admin: true },
      }),
      'GET /repos/ada/old/git/ref/heads/main': json(404, {}),
      'GET /repos/ada/old/git/ref/heads/master': json(200, { object: { sha: 'm1' } }),
      'POST /repos/ada/old/git/refs': json(201, {}),
    });
    expect(await repos.adopt('t', 'ada/old')).toEqual({
      fullName: 'ada/old',
      url: 'h/old',
      description: 'Old',
      mainCreated: true,
    });
    expect(bodies).toEqual([{ ref: 'refs/heads/main', sha: 'm1' }]);
    expect(seen.filter((s) => !s.startsWith('GET'))).toEqual(['POST /repos/ada/old/git/refs']);
  });

  it('refuses a repository unknown, not administered or empty (C6)', async () => {
    const none = host({ 'GET /repos/ada/x': json(404, {}) });
    await expect(none.repos.adopt('t', 'ada/x')).rejects.toMatchObject({
      code: 'repository_not_found',
    });
    const foreign = host({
      'GET /repos/org/y': json(200, { full_name: 'org/y', permissions: { admin: false } }),
    });
    await expect(foreign.repos.adopt('t', 'org/y')).rejects.toMatchObject({
      code: 'repository_not_allowed',
    });
    const empty = host({
      'GET /repos/ada/z': json(200, {
        full_name: 'ada/z',
        default_branch: 'main',
        permissions: { admin: true },
      }),
      'GET /repos/ada/z/git/ref/heads/main': json(409, { message: 'Git Repository is empty.' }),
    });
    await expect(empty.repos.adopt('t', 'ada/z')).rejects.toMatchObject({
      code: 'repository_empty',
    });
  });

  it('reads the paths of a branch and adds files in one commit there (C4)', async () => {
    const { repos, seen } = host({
      'GET /repos/ada/old/git/trees/staging': json(200, {
        tree: [
          { path: 'src', type: 'tree' },
          { path: 'src/a.js', type: 'blob' },
        ],
      }),
      'GET /repos/ada/old/git/ref/heads/staging': json(200, { object: { sha: 's1' } }),
      'GET /repos/ada/old/git/commits/s1': json(200, { tree: { sha: 't1' } }),
      'POST /repos/ada/old/git/trees': json(201, { sha: 't2' }),
      'POST /repos/ada/old/git/commits': json(201, { sha: 's2' }),
      'PATCH /repos/ada/old/git/refs/heads/staging': json(200, {}),
    });
    expect(await repos.paths('t', 'ada/old', 'staging')).toEqual(['src/a.js']);
    await repos.addFiles('t', 'ada/old', 'staging', [], 'none');
    expect(seen).toHaveLength(1);
    await repos.addFiles('t', 'ada/old', 'staging', [{ path: 'brief.md', content: 'x' }], 'm');
    expect(seen.at(-1)).toBe('PATCH /repos/ada/old/git/refs/heads/staging');
  });
});

describe('deleting a repository (022b)', () => {
  const answer = (status: number) =>
    githubRepositories({
      pause: async () => {},
      fetch: async () => new Response(status === 204 ? null : '{}', { status }),
    });

  it('counts a repository already gone as deleted, and reports a refusal', async () => {
    await expect(answer(204).remove('t', 'ada/old')).resolves.toBeUndefined();
    await expect(answer(404).remove('t', 'ada/old')).resolves.toBeUndefined();
    await expect(answer(403).remove('t', 'ada/old')).rejects.toThrow(/delete repository/);
  });
});
