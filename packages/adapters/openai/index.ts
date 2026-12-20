export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** Codex with a ChatGPT subscription talks to this endpoint (measured 2026-12-18). */
const UPSTREAM = 'https://chatgpt.com/backend-api/codex';

/** Request headers never passed on: the pass, the person's session, hop-by-hop and length. */
const DROPPED_REQUEST = new Set([
  'authorization',
  'x-api-key',
  'cookie',
  'host',
  'connection',
  'content-length',
  'accept-encoding',
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
  'chatgpt-account-id',
]);
const DROPPED_ANSWER = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'set-cookie',
]);

/** The parts of Codex's login file the relay needs. Pono never refreshes it (D-017). */
function loginOf(connection: string): { accessToken: string; accountId: string | null } | null {
  try {
    const parsed = JSON.parse(connection) as {
      tokens?: { access_token?: string; account_id?: string };
    };
    const accessToken = parsed.tokens?.access_token;
    return accessToken ? { accessToken, accountId: parsed.tokens?.account_id ?? null } : null;
  } catch {
    return null;
  }
}

const number = (value: string | null) =>
  value === null || value.trim() === '' || Number.isNaN(Number(value)) ? null : Number(value);

/**
 * Codex in a Pono sandbox (implements work's AgentRuntime). The agent's configuration points a
 * custom provider at Pono's relay with the pass as its key; it never holds the login file.
 * Codex asks before leaving its own sandbox (`on-request`, no network there), and its rules make
 * it ask before the commands Pono's rule watches, so Pono decides (`untrusted` is gone in Codex).
 */
export function codexRuntime(options: { fetch?: Fetch; model?: string } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const model = options.model ?? 'gpt-6.3-astra';
  return {
    agent: 'codex' as const,
    packages: ['@agentclientprotocol/codex-acp@2.16.1'],
    adapter: 'codex-acp',
    modelPaths: ['/codex/responses'],
    mode: null,
    skillsDir: '.codex/skills',
    environment(pass: string): Record<string, string> {
      return { PONO_PASS: pass, CODEX_HOME: '/home/node/.codex' };
    },
    files(relayUrl: string): { path: string; content: string }[] {
      const config = [
        `model = "${model}"`,
        'model_provider = "pono"',
        'approval_policy = "on-request"',
        'sandbox_mode = "workspace-write"',
        'check_for_update_on_startup = false',
        '',
        '[model_providers.pono]',
        'name = "Pono"',
        `base_url = "${relayUrl.replace(/\/$/, '')}/codex"`,
        'wire_api = "responses"',
        'env_key = "PONO_PASS"',
        '',
      ].join('\n');
      const rules = [['git', 'push'], ['curl'], ['wget'], ['rm']]
        .map(
          (pattern) =>
            `prefix_rule(pattern = [${pattern.map((word) => `"${word}"`).join(', ')}], decision = "prompt", justification = "Pono decides.")`,
        )
        .join('\n');
      return [
        { path: '.codex/config.toml', content: config },
        { path: '.codex/rules/default.rules', content: rules + '\n' },
      ];
    },
    async forward(input: {
      pathAndQuery: string;
      method: string;
      headers: Headers;
      body: ArrayBuffer | null;
      connection: string;
    }): Promise<Response> {
      const login = loginOf(input.connection);
      if (!login) return new Response('{"error":{"code":"agent_disconnected"}}', { status: 401 });
      const headers = new Headers();
      input.headers.forEach((value, name) => {
        if (!DROPPED_REQUEST.has(name.toLowerCase())) headers.set(name, value);
      });
      headers.set('authorization', `Bearer ${login.accessToken}`);
      if (login.accountId) headers.set('chatgpt-account-id', login.accountId);
      headers.set('originator', 'codex_cli_rs');
      const answer = await http(`${UPSTREAM}${input.pathAndQuery.replace(/^\/codex/, '')}`, {
        method: input.method,
        headers,
        ...(input.body ? { body: input.body } : {}),
      });
      const out = new Headers();
      answer.headers.forEach((value, name) => {
        if (!DROPPED_ANSWER.has(name.toLowerCase())) out.set(name, value);
      });
      return new Response(answer.body, { status: answer.status, headers: out });
    },
    /** `x-codex-primary-*` is the five-hour window, `x-codex-secondary-*` the week. */
    readQuota(headers: Headers) {
      return (
        [
          ['primary', 'five_hour'],
          ['secondary', 'seven_day'],
        ] as const
      ).flatMap(([which, window]) => {
        const used = number(headers.get(`x-codex-${which}-used-percent`));
        const after = number(headers.get(`x-codex-${which}-reset-after-seconds`));
        const at = number(headers.get(`x-codex-${which}-reset-at`));
        if (used === null && after === null && at === null) return [];
        const resetsAt =
          at !== null
            ? new Date(at * 1000)
            : after !== null
              ? new Date(Date.now() + after * 1000)
              : null;
        return [{ window, usedPercent: used, resetsAt }];
      });
    },
    refusal(status: number, headers: Headers) {
      if (status === 401) return { kind: 'token' as const };
      if (status !== 429) return null;
      const windows = this.readQuota(headers);
      const spent = windows.find((w) => (w.usedPercent ?? 0) >= 100) ?? null;
      if (!spent) return null; // a short rate limit: the agent retries
      return { kind: 'quota' as const, resetsAt: spent.resetsAt };
    },
  };
}
