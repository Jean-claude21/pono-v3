import { CHECKS_PATH, CHECKS_WORKFLOW } from './checks.ts';
import type { Fetch } from './index.ts';

const API = 'https://api.github.com';

/** A failure the person can act on; the projects feature reads `code`. */
export class GithubRepositoryError extends Error {
  constructor(
    readonly code:
      | 'repository_exists'
      | 'repository_not_found'
      | 'repository_not_allowed'
      | 'repository_empty'
      | 'host_failed',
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

  /** Files in one commit on a branch, built from Git objects. */
  const commitFiles = async (
    token: string,
    fullName: string,
    branch: string,
    files: { path: string; content: string }[],
    message: string,
  ) => {
    const ref = await settled(token, 'GET', `/repos/${fullName}/git/ref/heads/${branch}`);
    if (ref.status !== 200) throw fail(`read ${branch} ref`, ref.status, ref.data);
    const parent = String((ref.data.object as { sha: string }).sha);
    const commit = await settled(token, 'GET', `/repos/${fullName}/git/commits/${parent}`);
    if (commit.status !== 200) throw fail(`read ${branch} commit`, commit.status, commit.data);
    const baseTree = String((commit.data.tree as { sha: string }).sha);
    const tree = await settled(token, 'POST', `/repos/${fullName}/git/trees`, {
      base_tree: baseTree,
      tree: files.map((file) => ({
        path: file.path,
        mode: '100644',
        type: 'blob',
        content: file.content,
      })),
    });
    if (tree.status !== 201) throw fail('write tree', tree.status, tree.data);
    if (tree.data.sha === baseTree) return; // already there: a resumed step adds nothing
    const created = await settled(token, 'POST', `/repos/${fullName}/git/commits`, {
      message,
      tree: tree.data.sha,
      parents: [parent],
    });
    if (created.status !== 201) throw fail('write commit', created.status, created.data);
    const moved = await settled(token, 'PATCH', `/repos/${fullName}/git/refs/heads/${branch}`, {
      sha: created.data.sha,
    });
    if (moved.status !== 200) throw fail(`move ${branch}`, moved.status, moved.data);
  };

  /** Every file path on a branch (spec 022). */
  const branchPaths = async (token: string, fullName: string, branch: string) => {
    const tree = await settled(
      token,
      'GET',
      `/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    );
    if (tree.status !== 200) throw fail('read tree', tree.status, tree.data);
    return ((tree.data.tree ?? []) as { path: string; type: string }[])
      .filter((e) => e.type === 'blob')
      .map((e) => e.path);
  };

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
      await commitFiles(
        token,
        fullName,
        'main',
        rest,
        'Add the brief, the plan files and the ignore list',
      );
    },

    /**
     * The repositories the person can bring to Pono (spec 022): theirs or shared with them, with the
     * administration right the protection needs. Newest first, 100 at most.
     */
    async importable(token: string) {
      const { status, data } = await call(
        token,
        'GET',
        '/user/repos?affiliation=owner,collaborator,organization_member&sort=updated&per_page=100',
      );
      if (status !== 200) throw fail('list repositories', status, data);
      const list = (Array.isArray(data) ? data : []) as {
        full_name: string;
        description: string | null;
        private: boolean;
        html_url: string;
        archived?: boolean;
        permissions?: { admin?: boolean };
      }[];
      return list
        .filter((r) => r.permissions?.admin && !r.archived)
        .map((r) => ({
          fullName: r.full_name,
          description: r.description ?? '',
          private: r.private,
          url: r.html_url,
        }));
    },

    /**
     * Takes an existing repository (spec 022): it must exist, hold commits, and let the person
     * administer it. `main` is created from the default branch when missing; nothing else changes.
     */
    async adopt(token: string, fullName: string) {
      const repo = await call(token, 'GET', `/repos/${fullName}`);
      if (repo.status === 404)
        throw new GithubRepositoryError('repository_not_found', `${fullName} not found`);
      if (repo.status !== 200) throw fail('read repository', repo.status, repo.data);
      const permissions = repo.data.permissions as { admin?: boolean } | undefined;
      if (!permissions?.admin || repo.data.archived)
        throw new GithubRepositoryError('repository_not_allowed', `${fullName}: no admin right`);
      const name = String(repo.data.full_name);
      const main = await call(token, 'GET', `/repos/${name}/git/ref/heads/main`);
      let mainCreated = false;
      if (main.status !== 200) {
        const fallback = String(repo.data.default_branch ?? '');
        const from = fallback
          ? await call(token, 'GET', `/repos/${name}/git/ref/heads/${fallback}`)
          : { status: 409, data: {} };
        if (from.status === 409 || from.status === 404)
          throw new GithubRepositoryError('repository_empty', `${name} has no commit`);
        if (from.status !== 200) throw fail('read default branch', from.status, from.data);
        const created = await call(token, 'POST', `/repos/${name}/git/refs`, {
          ref: 'refs/heads/main',
          sha: (from.data.object as { sha: string }).sha,
        });
        if (created.status !== 201) throw fail('create main', created.status, created.data);
        mainCreated = true;
      }
      return {
        fullName: name,
        url: String(repo.data.html_url),
        description: String(repo.data.description ?? ''),
        mainCreated,
      };
    },

    /** Deletes a repository (spec 022b), only on the person's word; already gone counts as done. */
    async remove(token: string, fullName: string) {
      const { status, data } = await call(token, 'DELETE', `/repos/${fullName}`);
      if (status !== 204 && status !== 404) throw fail('delete repository', status, data);
    },

    /** Whether a branch already has a workflow (spec 022): its CI is then kept as it is. */
    async ownChecks(token: string, fullName: string, branch: string) {
      return (await branchPaths(token, fullName, branch)).some((p) =>
        /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(p),
      );
    },

    /** Every file path on a branch (spec 022): to add only what is missing. */
    paths: branchPaths,

    /** Adds files to a branch in one commit; files already there with the same content add nothing. */
    async addFiles(
      token: string,
      fullName: string,
      branch: string,
      files: { path: string; content: string }[],
      message: string,
    ) {
      if (files.length) await commitFiles(token, fullName, branch, files, message);
    },

    async pipeline(
      token: string,
      fullName: string,
      branch = 'main',
      file = { path: CHECKS_PATH, content: CHECKS_WORKFLOW },
    ) {
      const content = Buffer.from(file.content).toString('base64');
      const found = await call(
        token,
        'GET',
        `/repos/${fullName}/contents/${file.path}?ref=${encodeURIComponent(branch)}`,
      );
      if (found.status !== 200 && found.status !== 404)
        throw fail('read checks', found.status, found.data);
      const sha = found.status === 200 ? String(found.data.sha) : undefined;
      if (sha && String(found.data.content ?? '').replace(/\n/g, '') === content)
        return 'installed' as const;
      const put = await call(token, 'PUT', `/repos/${fullName}/contents/${file.path}`, {
        message: 'Add the project checks',
        branch,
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
