export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const UPSTREAM = 'https://api.anthropic.com';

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
]);
/** Answer headers recomputed by the server that relays them. */
const DROPPED_ANSWER = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
]);

/** What the agent's adapter passes on of the subscription's limits. */
interface RateLimit {
  status?: string;
  resetsAt?: number;
  unifiedWindows?: Record<string, { utilization?: number; resetsAt?: number } | undefined>;
}
/** A date the provider gave, in seconds or as text. */
function dateOf(value: unknown): Date | null {
  const date =
    typeof value === 'number'
      ? new Date(value * 1000)
      : typeof value === 'string'
        ? new Date(value)
        : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/**
 * Claude Code in a Pono sandbox (implements work's AgentRuntime, proof E3): the agent gets a pass
 * as its OAuth token and Pono's relay as its API address; the relay swaps the pass for the
 * person's subscription token. Nonessential traffic is off, since the provider is not reachable.
 */
export function claudeCodeRuntime(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    agent: 'claude' as const,
    packages: ['@agentclientprotocol/claude-agent-acp@0.118.1'],
    adapter: 'claude-agent-acp',
    modelPaths: ['/v1/messages', '/v1/messages/count_tokens'],
    mode: 'acceptEdits',
    /**
     * The person signs in to the unmodified program inside the sandbox (spec 063). Hosts: the
     * model and the token exchange, as the provider's network page lists them; the sign-in page
     * itself opens in the person's own browser.
     */
    signIn: {
      program: '~/pono/node_modules/@anthropic-ai/claude-agent-sdk-linux-*/claude',
      start: ['auth', 'login', '--claudeai'],
      status: ['auth', 'status'],
      end: ['auth', 'logout'],
      linkHosts: ['claude.ai', 'claude.com', 'platform.claude.com'],
      network: ['api.anthropic.com', 'platform.claude.com'],
      readStatus(stdout: string) {
        try {
          const said = JSON.parse(stdout) as { loggedIn?: unknown; loginExpiresAt?: unknown };
          const ends = said.loginExpiresAt ? new Date(said.loginExpiresAt as string) : null;
          return {
            signedIn: said.loggedIn === true,
            endsAt: ends && !Number.isNaN(ends.getTime()) ? ends : null,
          };
        } catch {
          return { signedIn: false, endsAt: null };
        }
      },
      /** The adapter's « quota exceeded » (its reset in the data), or the protocol's sign-in error. */
      readRefusal(error: unknown) {
        const said = error as {
          code?: unknown;
          data?: { errorKind?: unknown; resetsAt?: unknown; rateLimit?: RateLimit };
        } | null;
        if (said?.code === -32000) return { kind: 'token' as const };
        if (said?.data?.errorKind !== 'rate_limit' || said.data.rateLimit?.status !== 'rejected')
          return null;
        return {
          kind: 'quota' as const,
          resetsAt: dateOf(said.data.resetsAt) ?? dateOf(said.data.rateLimit.resetsAt),
        };
      },
      readUsage(update: unknown) {
        const windows = (update as { _meta?: { '_claude/rateLimit'?: RateLimit } } | null)?._meta?.[
          '_claude/rateLimit'
        ]?.unifiedWindows;
        return (['five_hour', 'seven_day'] as const).flatMap((window) => {
          const seen = windows?.[window];
          if (typeof seen?.utilization !== 'number') return [];
          return [
            {
              window,
              usedPercent: Math.min(100, Math.round(seen.utilization * 1000) / 10),
              resetsAt: dateOf(seen.resetsAt),
            },
          ];
        });
      },
      environment(): Record<string, string> {
        return { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1' };
      },
    },
    skillsDir: '.claude/skills',
    files(): { path: string; content: string }[] {
      return [];
    },
    readQuota(headers: Headers) {
      return (['5h', '7d'] as const).flatMap((span) => {
        const used = headers.get(`anthropic-ratelimit-unified-${span}-utilization`);
        const reset = headers.get(`anthropic-ratelimit-unified-${span}-reset`);
        if (used === null && reset === null) return [];
        return [
          {
            window: span === '5h' ? 'five_hour' : 'seven_day',
            usedPercent:
              used === null || Number.isNaN(Number(used))
                ? null
                : Math.round(Number(used) * 1000) / 10,
            resetsAt:
              reset === null || Number.isNaN(Number(reset)) ? null : new Date(Number(reset) * 1000),
          },
        ];
      });
    },
    refusal(status: number, headers: Headers) {
      if (status === 401) return { kind: 'token' as const };
      if (status !== 429 || headers.get('anthropic-ratelimit-unified-status') !== 'rejected')
        return null;
      const claim =
        headers.get('anthropic-ratelimit-unified-representative-claim') === 'seven_day'
          ? '7d'
          : '5h';
      const reset = Number(
        headers.get('anthropic-ratelimit-unified-reset') ??
          headers.get(`anthropic-ratelimit-unified-${claim}-reset`) ??
          NaN,
      );
      return {
        kind: 'quota' as const,
        resetsAt: Number.isNaN(reset) ? null : new Date(reset * 1000),
      };
    },
    environment(pass: string, relayUrl: string): Record<string, string> {
      return {
        CLAUDE_CODE_OAUTH_TOKEN: pass,
        ANTHROPIC_BASE_URL: relayUrl.replace(/\/$/, ''),
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
        DISABLE_AUTOUPDATER: '1',
      };
    },
    async forward(input: {
      pathAndQuery: string;
      method: string;
      headers: Headers;
      body: ArrayBuffer | null;
      connection: string;
    }): Promise<Response> {
      const headers = new Headers();
      input.headers.forEach((value, name) => {
        if (!DROPPED_REQUEST.has(name.toLowerCase())) headers.set(name, value);
      });
      headers.set('authorization', `Bearer ${input.connection}`);
      const answer = await http(`${UPSTREAM}${input.pathAndQuery}`, {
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
  };
}
