import { neonAgent } from './agent.ts';
import type { Fetch } from './index.ts';

const problem = (code: string, status: number) =>
  Object.assign(new Error(`database host: ${status}`), { code });

const API = 'https://console.neon.tech/api/v2';

/** The person's own Neon account, as a database tool: implements the tools' ToolHost. */
export function neonTool(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const headers = (key: string) => ({
    accept: 'application/json',
    authorization: `Bearer ${key}`,
    'content-type': 'application/json',
  });
  const checked = (response: Response) => {
    if (response.status === 401) throw problem('tool_key_refused', 401);
    if (response.status === 403) throw problem('tool_key_limited', 403);
    // The plan cannot own it: as many projects as it allows already, or a setting it does not have.
    if (response.status === 406) throw problem('database_not_allowed', 406);
    if (!response.ok) throw problem('tool_unreachable', response.status);
    return response;
  };
  return {
    id: 'neon',
    name: 'Neon',
    categories: ['database'] as const,
    selfHosted: false,
    agent: neonAgent,
    keyPage: 'https://console.neon.tech/app/settings/api-keys',
    /** Needs a personal key: it is the one that lists the organisations. */
    async probe({ key }: { key: string; address: string | null }) {
      const response = checked(
        await http(`${API}/users/me/organizations`, {
          headers: headers(key),
          signal: AbortSignal.timeout(15_000),
        }),
      );
      const { organizations = [] } = (await response.json()) as {
        organizations?: { id: string; name: string }[];
      };
      return {
        identity: organizations.map((o) => o.name).join(', ') || 'Neon',
        places: organizations.map((o) => ({ id: o.id, name: o.name })),
      };
    },
    /** A project changes owner; its address, password and branches stay (spec 030). */
    databases: {
      async accept(
        { key }: { key: string },
        { id, offer, place }: { id: string; offer: string; place: string },
      ): Promise<void> {
        checked(
          await http(
            `${API}/projects/${encodeURIComponent(id)}/transfer_requests/${encodeURIComponent(offer)}`,
            {
              method: 'PUT',
              headers: headers(key),
              body: JSON.stringify({ org_id: place }),
              signal: AbortSignal.timeout(60_000),
            },
          ),
        );
      },
      async has(
        { key }: { key: string },
        { id, place }: { id: string; place: string },
      ): Promise<boolean> {
        const response = await http(`${API}/projects/${encodeURIComponent(id)}`, {
          headers: headers(key),
          signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) return false;
        const { project } = (await response.json()) as { project?: { org_id?: string } };
        return project?.org_id === place;
      },
      page: (id: string) => `https://console.neon.tech/app/projects/${encodeURIComponent(id)}`,
    },
  };
}
