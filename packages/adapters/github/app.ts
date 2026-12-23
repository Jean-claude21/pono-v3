import { createHmac, createSign, timingSafeEqual } from 'node:crypto';

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.github.com';

const b64url = (value: Buffer | string) =>
  Buffer.from(value).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/**
 * Pono's GitHub App (proof E4): one-hour installation tokens limited to one repository, with
 * explicit permissions (contents and pull requests in write, nothing on workflows), revoked after
 * use. Implements work's CodeHost.
 */
export function githubApp(options: {
  appId: string;
  /** PEM private key of the app. */
  privateKey: string;
  webhookSecret: string;
  fetch?: Fetch;
  now?: () => number;
}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const now = options.now ?? (() => Date.now());

  function appJwt(): string {
    const iat = Math.floor(now() / 1000) - 60;
    const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = b64url(JSON.stringify({ iat, exp: iat + 540, iss: options.appId }));
    const signer = createSign('RSA-SHA256');
    signer.update(`${header}.${payload}`);
    return `${header}.${payload}.${b64url(signer.sign(options.privateKey))}`;
  }

  async function call<T>(method: string, path: string, auth: string, body?: unknown): Promise<T> {
    const response = await http(`${API}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: auth,
        'x-github-api-version': '2022-11-28',
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.status === 204) return undefined as T;
    const data = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) {
      throw Object.assign(
        new Error(`code host ${method} ${path.split('?')[0]}: ${response.status}`),
        {
          status: response.status,
          code: 'code_host_failed',
        },
      );
    }
    return data;
  }

  /** One token for one repository, with these rights only. */
  async function grant(fullName: string, permissions: Record<string, 'read' | 'write'>) {
    const [owner, repo] = fullName.split('/');
    const installation = await call<{ id: number }>(
      'GET',
      `/repos/${owner}/${repo}/installation`,
      `Bearer ${appJwt()}`,
    );
    return call<{ token: string; expires_at: string }>(
      'POST',
      `/app/installations/${installation.id}/access_tokens`,
      `Bearer ${appJwt()}`,
      { repositories: [repo], permissions },
    );
  }

  /** The reading keys of a repository belong to its administration: a token for that alone. */
  async function asAdministrator<T>(fullName: string, act: (auth: string) => Promise<T>) {
    const { token } = await grant(fullName, { administration: 'write', metadata: 'read' });
    try {
      return await act(`Bearer ${token}`);
    } finally {
      await call('DELETE', '/installation/token', `Bearer ${token}`).catch(() => undefined);
    }
  }

  return {
    /** Whether the code host knows the app with its key (spec 013, health). */
    async check(): Promise<void> {
      await call('GET', '/app', `Bearer ${appJwt()}`);
    },
    async repositoryToken(fullName: string): Promise<{ token: string; expiresAt: Date }> {
      const granted = await grant(fullName, {
        contents: 'write',
        pull_requests: 'write',
        metadata: 'read',
        // Reading the pull request's checks (spec 010): read only.
        checks: 'read',
        statuses: 'read',
      });
      return { token: granted.token, expiresAt: new Date(granted.expires_at) };
    },
    async revoke(token: string): Promise<void> {
      await call('DELETE', '/installation/token', `Bearer ${token}`).catch(() => undefined);
    },
    /** Where a host reads the repository with a key (spec 025). */
    source(fullName: string): { provider: string; path: string; ssh: string } {
      return { provider: 'github', path: fullName, ssh: `git@github.com:${fullName}.git` };
    },
    /** A key that reads this repository and nothing else; its id. */
    async addReadKey(fullName: string, title: string, publicKey: string): Promise<string> {
      return asAdministrator(fullName, async (auth) => {
        const made = await call<{ id: number }>('POST', `/repos/${fullName}/keys`, auth, {
          title,
          key: publicKey,
          read_only: true,
        });
        return String(made.id);
      });
    },
    /** Already gone counts as done. */
    async removeReadKey(fullName: string, id: string): Promise<void> {
      await asAdministrator(fullName, (auth) =>
        call('DELETE', `/repos/${fullName}/keys/${encodeURIComponent(id)}`, auth),
      ).catch((error: { status?: number }) => {
        if (error.status !== 404) throw error;
      });
    },
    gitUrl(fullName: string): string {
      return `https://github.com/${fullName}.git`;
    },
    gitAuthHeader(token: string): string {
      return `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
    },
    async pullRequest(
      token: string,
      fullName: string,
      input: { head: string; base: string; title: string; body: string },
    ): Promise<{ number: number; url: string; created: boolean }> {
      const [owner] = fullName.split('/');
      const open = await call<{ number: number; html_url: string }[]>(
        'GET',
        `/repos/${fullName}/pulls?state=open&head=${encodeURIComponent(`${owner}:${input.head}`)}&base=${encodeURIComponent(input.base)}`,
        `Bearer ${token}`,
      );
      if (open[0]) return { number: open[0].number, url: open[0].html_url, created: false };
      const made = await call<{ number: number; html_url: string }>(
        'POST',
        `/repos/${fullName}/pulls`,
        `Bearer ${token}`,
        { head: input.head, base: input.base, title: input.title, body: input.body },
      );
      return { number: made.number, url: made.html_url, created: true };
    },
    async checks(
      token: string,
      fullName: string,
      number: number,
    ): Promise<{
      state: 'none' | 'pending' | 'success' | 'failure';
      url: string | null;
      failed: string[];
    }> {
      const pr = await call<{ head: { sha: string }; html_url: string }>(
        'GET',
        `/repos/${fullName}/pulls/${number}`,
        `Bearer ${token}`,
      );
      const runs = await call<{
        total_count: number;
        check_runs: { name: string; status: string; conclusion: string | null }[];
      }>(
        'GET',
        `/repos/${fullName}/commits/${pr.head.sha}/check-runs?per_page=100`,
        `Bearer ${token}`,
      );
      const url = `${pr.html_url}/checks`;
      if (!runs.total_count) return { state: 'none', url: null, failed: [] };
      if (runs.check_runs.some((run) => run.status !== 'completed'))
        return { state: 'pending', url, failed: [] };
      const failed = runs.check_runs
        .filter((run) => !['success', 'neutral', 'skipped'].includes(run.conclusion ?? ''))
        .map((run) => run.name);
      return { state: failed.length ? 'failure' : 'success', url, failed };
    },
    async merge(
      token: string,
      fullName: string,
      number: number,
    ): Promise<{ merged: true } | { merged: false; reason: string }> {
      try {
        await call('PUT', `/repos/${fullName}/pulls/${number}/merge`, `Bearer ${token}`, {
          merge_method: 'squash',
        });
        return { merged: true };
      } catch (error) {
        const status = (error as { status?: number }).status;
        // 405: the host's rules refuse it (required checks not green, reviews), or the branch
        // conflicts with its base: the pull request says which. 409: conflict.
        if (status === 405) {
          const pull = (await call(
            'GET',
            `/repos/${fullName}/pulls/${number}`,
            `Bearer ${token}`,
          ).catch(() => null)) as { mergeable_state?: string } | null;
          return {
            merged: false,
            reason: pull?.mergeable_state === 'dirty' ? 'conflict' : 'not_mergeable',
          };
        }
        if (status === 409) return { merged: false, reason: 'conflict' };
        throw error;
      }
    },
    verifyWebhook(body: string, headers: Headers): boolean {
      const signature = headers.get('x-hub-signature-256');
      if (!signature?.startsWith('sha256=')) return false;
      const expected = createHmac('sha256', options.webhookSecret).update(body).digest();
      const given = Buffer.from(signature.slice(7), 'hex');
      return given.length === expected.length && timingSafeEqual(given, expected);
    },
    closedPullRequest(
      body: string,
      headers: Headers,
    ): { fullName: string; branch: string; merged: boolean } | null {
      if (headers.get('x-github-event') !== 'pull_request') return null;
      const event = JSON.parse(body) as {
        action?: string;
        repository?: { full_name?: string };
        pull_request?: { head?: { ref?: string }; merged?: boolean };
      };
      const fullName = event.repository?.full_name;
      const branch = event.pull_request?.head?.ref;
      return event.action === 'closed' && fullName && branch
        ? { fullName, branch, merged: event.pull_request?.merged === true }
        : null;
    },
    failedChecks(
      body: string,
      headers: Headers,
    ): { fullName: string; branch: string; prNumber: number | null } | null {
      if (headers.get('x-github-event') !== 'check_suite') return null;
      const event = JSON.parse(body) as {
        action?: string;
        repository?: { full_name?: string };
        check_suite?: {
          head_branch?: string | null;
          conclusion?: string | null;
          pull_requests?: { number?: number }[];
        };
      };
      const suite = event.check_suite;
      const fullName = event.repository?.full_name;
      const branch = suite?.head_branch;
      const red = ['failure', 'timed_out', 'action_required', 'startup_failure'].includes(
        suite?.conclusion ?? '',
      );
      return event.action === 'completed' && red && fullName && branch
        ? { fullName, branch, prNumber: suite?.pull_requests?.[0]?.number ?? null }
        : null;
    },
  };
}
