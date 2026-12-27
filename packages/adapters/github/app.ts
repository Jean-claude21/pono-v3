import { createHmac, createSign, timingSafeEqual } from 'node:crypto';

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.github.com';

const b64url = (value: Buffer | string) =>
  Buffer.from(value).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

interface PullFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
}
const FILE_STATE: Record<string, 'added' | 'changed' | 'removed' | 'renamed'> = {
  added: 'added',
  copied: 'added',
  removed: 'removed',
  renamed: 'renamed',
};

interface Written {
  id: number;
  body: string | null;
  html_url: string;
}
const ISSUE_ACTION: Record<string, 'opened' | 'labelled' | 'closed'> = {
  opened: 'opened',
  reopened: 'opened',
  labeled: 'labelled',
  closed: 'closed',
};
/** An issue or a remark, in Pono's words (the bells feature's CodeArrival). */
type Arrival =
  | {
      kind: 'issue';
      action: 'opened' | 'labelled' | 'closed';
      fullName: string;
      number: number;
      title: string;
      body: string;
      url: string;
      by: string;
      label: string | null;
    }
  | {
      kind: 'remark';
      fullName: string;
      number: number;
      review: number | null;
      id: string;
      asks: boolean;
      body: string;
      url: string;
      by: string;
    };

interface CheckRun {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  output?: { annotations_count?: number };
}
/** The line every pull request text of Pono carries. */
const PR_MARK = 'Checked by Pono:';

const isRed = (run: Pick<CheckRun, 'conclusion'>) =>
  !['success', 'neutral', 'skipped'].includes(run.conclusion ?? '');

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

  /**
   * The red checks the host refused to run (no minutes left, a payment refused): it calls them
   * failed, and only says why in a note. The code has nothing to do with it (spec 050).
   */
  const unstartedOf = async (fullName: string, red: readonly CheckRun[], auth: string) => {
    const names: string[] = [];
    for (const run of red.slice(0, 10)) {
      if (!run.output?.annotations_count) continue;
      const notes = await call<{ message?: string | null }[]>(
        'GET',
        `/repos/${fullName}/check-runs/${run.id}/annotations?per_page=5`,
        auth,
      ).catch(() => []);
      if (notes.some((n) => /^The job was not started/.test(n.message ?? ''))) names.push(run.name);
    }
    return names;
  };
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
      const open = await call<{ number: number; html_url: string; body: string | null }[]>(
        'GET',
        `/repos/${fullName}/pulls?state=open&head=${encodeURIComponent(`${owner}:${input.head}`)}&base=${encodeURIComponent(input.base)}`,
        `Bearer ${token}`,
      );
      if (open[0]) {
        // A new delivery on the same pull request: Pono's own text says what is true now (062). A
        // text without its mark was written by someone else, and stays.
        if (open[0].body?.includes(PR_MARK) && open[0].body !== input.body)
          await call('PATCH', `/repos/${fullName}/pulls/${open[0].number}`, `Bearer ${token}`, {
            body: input.body,
          }).catch(() => undefined);
        return { number: open[0].number, url: open[0].html_url, created: false };
      }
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
      state: 'none' | 'pending' | 'success' | 'failure' | 'not_started';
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
        check_runs: CheckRun[];
      }>(
        'GET',
        `/repos/${fullName}/commits/${pr.head.sha}/check-runs?per_page=100`,
        `Bearer ${token}`,
      );
      const url = `${pr.html_url}/checks`;
      if (!runs.total_count) return { state: 'none', url: null, failed: [] };
      if (runs.check_runs.some((run) => run.status !== 'completed'))
        return { state: 'pending', url, failed: [] };
      const red = runs.check_runs.filter(isRed);
      const unstarted = await unstartedOf(fullName, red, `Bearer ${token}`);
      const failed = red.map((run) => run.name).filter((name) => !unstarted.includes(name));
      return {
        state: failed.length ? 'failure' : unstarted.length ? 'not_started' : 'success',
        url,
        failed,
      };
    },
    async files(token: string, fullName: string, number: number) {
      // A hundred per page; past three pages nobody reads the rest here.
      const pages = 3;
      const found: PullFile[] = [];
      for (let page = 1; page <= pages; page += 1) {
        const read = await call<PullFile[]>(
          'GET',
          `/repos/${fullName}/pulls/${number}/files?per_page=100&page=${page}`,
          `Bearer ${token}`,
        );
        found.push(...read);
        if (read.length < 100) break;
      }
      return {
        files: found.map((file) => ({
          path: file.filename,
          state: FILE_STATE[file.status] ?? ('changed' as const),
          added: file.additions,
          removed: file.deletions,
          patch: file.patch && file.patch.length <= 60_000 ? file.patch : null,
        })),
        more: found.length === pages * 100,
      };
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
    /**
     * What `staging` holds that `main` does not (spec 026): its commit, how its checks ended, and the
     * migrations it adds. The host lists 300 files at most: `whole` says whether all were read.
     */
    async ahead(
      token: string,
      fullName: string,
      from = 'staging',
      to = 'main',
    ): Promise<{
      commit: string;
      commits: number;
      checks: 'none' | 'pending' | 'success' | 'failure';
      failed: string[];
      /** Among the failed, those the host never ran. */
      unstarted: string[];
      migrations: { path: string; sql: string | null }[];
      whole: boolean;
    }> {
      const auth = `Bearer ${token}`;
      const { sha } = await call<{ sha: string }>(
        'GET',
        `/repos/${fullName}/commits/${from}`,
        auth,
      );
      const [diff, runs] = await Promise.all([
        call<{
          ahead_by: number;
          files?: { filename: string; status: string; patch?: string }[];
        }>('GET', `/repos/${fullName}/compare/${to}...${sha}`, auth),
        call<{ check_runs: CheckRun[] }>(
          'GET',
          `/repos/${fullName}/commits/${sha}/check-runs?per_page=100`,
          auth,
        ),
      ]);
      // Merging cancels the run its pull request had just started, on a commit already checked.
      const told = runs.check_runs.filter(
        (r) =>
          r.conclusion !== 'cancelled' ||
          !runs.check_runs.some((o) => o.name === r.name && o.conclusion !== 'cancelled'),
      );
      const red = told.filter((r) => r.status === 'completed' && isRed(r));
      const files = diff.files ?? [];
      return {
        commit: sha,
        commits: diff.ahead_by,
        checks: !told.length
          ? 'none'
          : red.length
            ? 'failure'
            : told.some((r) => r.status !== 'completed')
              ? 'pending'
              : 'success',
        failed: red.map((r) => r.name),
        unstarted: await unstartedOf(fullName, red, auth),
        migrations: files
          .filter((f) => f.filename.endsWith('.sql') && f.status !== 'removed')
          .map((f) => ({
            path: f.filename,
            sql:
              f.patch === undefined
                ? null
                : f.patch
                    .split('\n')
                    .filter((line) => line.startsWith('+'))
                    .map((line) => line.slice(1))
                    .join('\n'),
          })),
        whole: files.length < 300,
      };
    },
    /**
     * Brings one exact commit of `staging` to `main` (spec 026): refused if the branch moved since.
     * A merge commit, so that both branches keep the same history. Done twice, the same result.
     */
    async promote(
      token: string,
      fullName: string,
      input: { commit: string; title: string; body: string },
    ): Promise<{ commit: string }> {
      const auth = `Bearer ${token}`;
      const refused = (code: string) => Object.assign(new Error('not merged'), { code });
      const { ahead_by } = await call<{ ahead_by: number }>(
        'GET',
        `/repos/${fullName}/compare/main...${input.commit}`,
        auth,
      );
      if (ahead_by > 0) {
        const pull = await this.pullRequest(token, fullName, {
          head: 'staging',
          base: 'main',
          title: input.title,
          body: input.body,
        });
        await call('PUT', `/repos/${fullName}/pulls/${pull.number}/merge`, auth, {
          merge_method: 'merge',
          sha: input.commit,
        }).catch((error: { status?: number }) => {
          if (error.status === 409) throw refused('release_moved');
          if (error.status === 405) throw refused('release_not_merged');
          throw error;
        });
      }
      const { sha } = await call<{ sha: string }>('GET', `/repos/${fullName}/commits/main`, auth);
      return { commit: sha };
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
    /** What someone wrote at the host that may be for Pono (spec 049); never what a robot did. */
    arrival(body: string, headers: Headers): Arrival | null {
      const name = headers.get('x-github-event');
      if (!['issues', 'issue_comment', 'pull_request_review'].includes(name ?? '')) return null;
      const event = JSON.parse(body) as {
        action?: string;
        sender?: { login?: string; type?: string };
        repository?: { full_name?: string };
        label?: { name?: string };
        issue?: Written & { number: number; title: string; pull_request?: unknown };
        comment?: Written;
        review?: Written & { state?: string };
        pull_request?: { number: number };
      };
      const fullName = event.repository?.full_name;
      const by = event.sender?.login;
      if (!fullName || !by || event.sender?.type !== 'User') return null;
      if (name === 'issues') {
        const action = ISSUE_ACTION[event.action ?? ''];
        const { issue } = event;
        return action && issue
          ? {
              kind: 'issue',
              action,
              fullName,
              number: issue.number,
              title: issue.title,
              body: issue.body ?? '',
              url: issue.html_url,
              by,
              label: event.label?.name ?? null,
            }
          : null;
      }
      const review = name === 'pull_request_review' ? event.review : undefined;
      const written = review ?? event.comment;
      const number =
        event.pull_request?.number ?? (event.issue?.pull_request ? event.issue.number : undefined);
      if (!written || !number || event.action !== (review ? 'submitted' : 'created')) return null;
      return {
        kind: 'remark',
        fullName,
        number,
        review: review ? review.id : null,
        id: `${review ? 'review' : 'comment'}:${written.id}`,
        asks: review?.state?.toLowerCase() === 'changes_requested',
        body: written.body ?? '',
        url: written.html_url,
        by,
      };
    },
    /** Whether this person may write in the repository; someone the host does not know may not. */
    async mayWrite(token: string, fullName: string, login: string): Promise<boolean> {
      try {
        const { permission } = await call<{ permission: string }>(
          'GET',
          `/repos/${fullName}/collaborators/${encodeURIComponent(login)}/permission`,
          `Bearer ${token}`,
        );
        return permission === 'admin' || permission === 'write';
      } catch (error) {
        if ((error as { status?: number }).status === 404) return false;
        throw error;
      }
    },
    /** What a review says of each line it points at. */
    async reviewLines(token: string, fullName: string, number: number, review: number) {
      const said = await call<
        { path: string; line?: number | null; original_line?: number | null; body: string }[]
      >(
        'GET',
        `/repos/${fullName}/pulls/${number}/reviews/${review}/comments?per_page=100`,
        `Bearer ${token}`,
      );
      return said.map((l) => ({
        path: l.path,
        line: l.line ?? l.original_line ?? null,
        body: l.body,
      }));
    },
    /** Answers under an issue, with a token for that alone; refused when the app has no such right. */
    async answerIssue(fullName: string, number: number, text: string): Promise<void> {
      const { token } = await grant(fullName, { issues: 'write', metadata: 'read' });
      try {
        await call('POST', `/repos/${fullName}/issues/${number}/comments`, `Bearer ${token}`, {
          body: text,
        });
      } finally {
        await call('DELETE', '/installation/token', `Bearer ${token}`).catch(() => undefined);
      }
    },
    /** The checks of a branch ended, green or red; cancelled ones say nothing (spec 028). */
    endedChecks(
      body: string,
      headers: Headers,
    ): { fullName: string; branch: string; red: boolean } | null {
      const red = this.failedChecks(body, headers);
      if (red) return { fullName: red.fullName, branch: red.branch, red: true };
      if (headers.get('x-github-event') !== 'check_suite') return null;
      const event = JSON.parse(body) as {
        action?: string;
        repository?: { full_name?: string };
        check_suite?: { head_branch?: string | null; conclusion?: string | null };
      };
      const fullName = event.repository?.full_name;
      const branch = event.check_suite?.head_branch;
      return event.action === 'completed' &&
        event.check_suite?.conclusion === 'success' &&
        fullName &&
        branch
        ? { fullName, branch, red: false }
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
