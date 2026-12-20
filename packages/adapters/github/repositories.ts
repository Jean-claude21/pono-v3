import { CHECKS_PATH, CHECKS_WORKFLOW } from './checks.ts';
import type { Fetch } from './index.ts';

const API = 'https://api.github.com';

/** A failure the person can act on; the projects feature reads `code`. */
export class GithubRepositoryError extends Error {
  constructor(
    readonly code: 'repository_exists' | 'host_failed',
    message: string,
  ) {
    super(message);
    this.name = 'GithubRepositoryError';
  }
}

/**
 * Repositories in the person's account, acting with their own user token (a GitHub App user
 * authorization with the « Administration » permission). Implements the projects' RepositoryHost.
 */
export function githubRepositories(
  options: { fetch?: Fetch; pause?: (ms: number) => Promise<void> } = {},
) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const pause = options.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const call = async (token: string, method: string, path: string, body?: unknown) => {
    const response = await http(`${API}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'user-agent': 'pono',
        'x-github-api-version': '2022-11-28',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return {
      status: response.status,
      data: text ? (JSON.parse(text) as Record<string, unknown>) : {},
    };
  };
  /**
   * A fresh repository is eventually consistent: right after its first commit, Git data reads and
   * writes can answer 404 or 409 for a few seconds (seen 2026-12-18). Those are asked again.
   */
  const settled = async (token: string, method: string, path: string, body?: unknown) => {
    let answer = await call(token, method, path, body);
    for (
      let i = 0;
      i < 6 && (answer.status === 404 || answer.status === 409 || answer.status >= 500);
      i += 1
    ) {
      await pause(1500);
      answer = await call(token, method, path, body);
    }
    return answer;
  };
  const fail = (what: string, status: number, data: Record<string, unknown>) =>
    new GithubRepositoryError(
      'host_failed',
      `GitHub ${what}: ${status} ${String(data.message ?? '')}`,
    );

  return {
    async create(token: string, input: { name: string; description: string }) {
      const { status, data } = await call(token, 'POST', '/user/repos', {
        name: input.name,
        description: input.description.slice(0, 350),
        private: true,
        auto_init: false,
        has_wiki: false,
      });
      if (status === 422 && JSON.stringify(data).includes('already exists')) {
        throw new GithubRepositoryError('repository_exists', `${input.name} already exists`);
      }
      if (status !== 201) throw fail('create repository', status, data);
      return { fullName: String(data.full_name), url: String(data.html_url) };
    },

    async seed(token: string, fullName: string, files: { path: string; content: string }[]) {
      const [first, ...rest] = files;
      if (!first) return;
      // An empty repository has no branch: the first file creates `main`.
      const existing = await call(
        token,
        'GET',
        `/repos/${fullName}/contents/${first.path}?ref=main`,
      );
      if (existing.status === 404 || existing.status === 409) {
        const put = await call(token, 'PUT', `/repos/${fullName}/contents/${first.path}`, {
          message: 'Start the project',
          branch: 'main',
          content: Buffer.from(first.content).toString('base64'),
        });
        if (put.status !== 201) throw fail('first commit', put.status, put.data);
      } else if (existing.status !== 200) {
        throw fail('read main', existing.status, existing.data);
      }
      if (rest.length === 0) return;
      // The other files in one commit, built from Git objects.
      const ref = await settled(token, 'GET', `/repos/${fullName}/git/ref/heads/main`);
      if (ref.status !== 200) throw fail('read main ref', ref.status, ref.data);
      const parent = String((ref.data.object as { sha: string }).sha);
      const commit = await settled(token, 'GET', `/repos/${fullName}/git/commits/${parent}`);
      if (commit.status !== 200) throw fail('read main commit', commit.status, commit.data);
      const baseTree = String((commit.data.tree as { sha: string }).sha);
      const tree = await settled(token, 'POST', `/repos/${fullName}/git/trees`, {
        base_tree: baseTree,
        tree: rest.map((file) => ({
          path: file.path,
          mode: '100644',
          type: 'blob',
          content: file.content,
        })),
      });
      if (tree.status !== 201) throw fail('write tree', tree.status, tree.data);
      if (tree.data.sha === baseTree) return; // already there: a resumed seed adds nothing
      const created = await settled(token, 'POST', `/repos/${fullName}/git/commits`, {
        message: 'Add the brief, the plan files and the ignore list',
        tree: tree.data.sha,
        parents: [parent],
      });
      if (created.status !== 201) throw fail('write commit', created.status, created.data);
      const moved = await settled(token, 'PATCH', `/repos/${fullName}/git/refs/heads/main`, {
        sha: created.data.sha,
      });
      if (moved.status !== 200) throw fail('move main', moved.status, moved.data);
    },

    async pipeline(
      token: string,
      fullName: string,
      file = { path: CHECKS_PATH, content: CHECKS_WORKFLOW },
    ) {
      const content = Buffer.from(file.content).toString('base64');
      const found = await call(token, 'GET', `/repos/${fullName}/contents/${file.path}?ref=main`);
      if (found.status !== 200 && found.status !== 404)
        throw fail('read checks', found.status, found.data);
      const sha = found.status === 200 ? String(found.data.sha) : undefined;
      if (sha && String(found.data.content ?? '').replace(/\n/g, '') === content)
        return 'installed' as const;
      const put = await call(token, 'PUT', `/repos/${fullName}/contents/${file.path}`, {
        message: 'Add the project checks',
        branch: 'main',
        content,
        ...(sha ? { sha } : {}),
      });
      // Without the app's `workflows` permission GitHub refuses any file under .github/workflows/.
      if (put.status === 403 || put.status === 404) return 'unavailable' as const;
      if (put.status !== 200 && put.status !== 201)
        throw fail('write checks', put.status, put.data);
      return 'installed' as const;
    },

    async branch(token: string, fullName: string, branch: string) {
      const found = await call(token, 'GET', `/repos/${fullName}/git/ref/heads/${branch}`);
      if (found.status === 200) return;
      const main = await settled(token, 'GET', `/repos/${fullName}/git/ref/heads/main`);
      if (main.status !== 200) throw fail('read main ref', main.status, main.data);
      const created = await call(token, 'POST', `/repos/${fullName}/git/refs`, {
        ref: `refs/heads/${branch}`,
        sha: (main.data.object as { sha: string }).sha,
      });
      if (created.status !== 201) throw fail(`create ${branch}`, created.status, created.data);
    },

    async protect(token: string, fullName: string, branches: readonly string[]) {
      for (const branch of branches) {
        const { status, data } = await call(
          token,
          'PUT',
          `/repos/${fullName}/branches/${branch}/protection`,
          {
            required_status_checks: null,
            enforce_admins: false,
            required_pull_request_reviews: { required_approving_review_count: 0 },
            restrictions: null,
          },
        );
        // A private repository on a free personal plan cannot be protected: Pono stays the gate.
        if (status === 403 && /upgrade|pro\b/i.test(String(data.message ?? '')))
          return 'unavailable' as const;
        if (status !== 200) throw fail(`protect ${branch}`, status, data);
      }
      return 'protected' as const;
    },

    /** For tests and the handover (030): removes the repository. */
    async delete(token: string, fullName: string) {
      const { status, data } = await call(token, 'DELETE', `/repos/${fullName}`);
      if (status !== 204 && status !== 404) throw fail('delete repository', status, data);
    },
  };
}
