import { describe, expect, it } from 'vitest';
import { CHECKS_PATH, CHECKS_WORKFLOW } from './checks.ts';
import { githubRepositories } from './repositories.ts';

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
  const file = { path: '.github/workflows/checks.yml', content: 'name: checks\n' };
  const encoded = Buffer.from(file.content).toString('base64');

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
    expect(await repos.pipeline('t', 'ada/shop', file)).toBe('installed');
    expect(puts).toEqual([{ message: 'Add the project checks', branch: 'main', content: encoded }]);
  });

  it('writes nothing when the same file is there, replaces a different one (C5)', async () => {
    const same = host(
      json(200, { sha: 's1', content: `${encoded.slice(0, 8)}\n${encoded.slice(8)}` }),
      json(500, {}),
    );
    expect(await same.repos.pipeline('t', 'ada/shop', file)).toBe('installed');
    expect(same.puts).toEqual([]);
    const other = host(json(200, { sha: 's1', content: 'b2xk' }), json(200, {}));
    expect(await other.repos.pipeline('t', 'ada/shop', file)).toBe('installed');
    expect(other.puts[0]).toMatchObject({ sha: 's1', content: encoded });
  });

  it('is unavailable when the host refuses pipeline files (C4)', async () => {
    const { repos } = host(
      json(404, {}),
      json(403, { message: 'refusing to allow a GitHub App to create or update workflow' }),
    );
    expect(await repos.pipeline('t', 'ada/shop', file)).toBe('unavailable');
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
  });
});
