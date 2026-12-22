import { neonAgent } from './agent.ts';
import type { Fetch } from './index.ts';

const problem = (code: string, status: number) =>
  Object.assign(new Error(`database host: ${status}`), { code });

/** The person's own Neon account, as a database tool: implements the tools' ToolHost. */
export function neonTool(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    id: 'neon',
    name: 'Neon',
    category: 'database' as const,
    selfHosted: false,
    agent: neonAgent,
    keyPage: 'https://console.neon.tech/app/settings/api-keys',
    /** Needs a personal key: it is the one that lists the organisations. */
    async probe({ key }: { key: string; address: string | null }) {
      const response = await http('https://console.neon.tech/api/v2/users/me/organizations', {
        headers: { accept: 'application/json', authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 401) throw problem('tool_key_refused', 401);
      if (response.status === 403) throw problem('tool_key_limited', 403);
      if (!response.ok) throw problem('tool_unreachable', response.status);
      const { organizations = [] } = (await response.json()) as {
        organizations?: { id: string; name: string }[];
      };
      return {
        identity: organizations.map((o) => o.name).join(', ') || 'Neon',
        places: organizations.map((o) => ({ id: o.id, name: o.name })),
      };
    },
  };
}
