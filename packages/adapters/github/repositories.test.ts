import { describe, expect, it } from 'vitest';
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
