export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const problem = (code: string, status: number) =>
  Object.assign(new Error(`hosting: ${status}`), { code });

/**
 * The person's own Coolify server, as a hosting tool: implements the tools' ToolHost. `fetch` must
 * refuse private addresses and redirects: the address comes from the person.
 */
export function coolifyTool(options: { fetch: Fetch }) {
  async function get<T>(access: { key: string; address: string | null }, path: string) {
    const response = await options.fetch(`${access.address}/api/v1${path}`, {
      headers: { accept: 'application/json', authorization: `Bearer ${access.key}` },
    });
    const data = (await response.json().catch(() => null)) as T | { message?: string } | null;
    if (response.ok && data) return data as T;
    const said = (data as { message?: string } | null)?.message ?? '';
    if (/disabled|not enabled/i.test(said)) throw problem('tool_api_off', response.status);
    if (response.status === 401) throw problem('tool_key_refused', 401);
    if (response.status === 403) throw problem('tool_key_limited', 403);
    // Another site, or a page instead of an answer.
    throw problem('tool_unreachable', response.status);
  }
  return {
    id: 'coolify',
    name: 'Coolify',
    category: 'hosting' as const,
    selfHosted: true,
    keyPage: '/security/api-tokens',
    async probe(access: { key: string; address: string | null }) {
      const [team, servers] = await Promise.all([
        get<{ name?: string }>(access, '/teams/current'),
        get<{ uuid: string; name: string }[]>(access, '/servers'),
      ]);
      if (!Array.isArray(servers)) throw problem('tool_unreachable', 200);
      return {
        identity: team.name || 'Coolify',
        places: servers.map((s) => ({ id: s.uuid, name: s.name })),
      };
    },
  };
}
