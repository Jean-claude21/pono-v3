export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.netlify.com/api/v1';

const problem = (code: string, status: number) =>
  Object.assign(new Error(`hosting: ${status}`), { code });

/** The person's Netlify account, as a hosting tool: implements the tools' ToolHost. */
export function netlifyTool(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  async function get<T>(key: string, path: string): Promise<T> {
    const response = await http(`${API}${path}`, {
      headers: { accept: 'application/json', authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 401) throw problem('tool_key_refused', 401);
    if (response.status === 403) throw problem('tool_key_limited', 403);
    if (!response.ok) throw problem('tool_unreachable', response.status);
    return (await response.json()) as T;
  }
  return {
    id: 'netlify',
    name: 'Netlify',
    category: 'hosting' as const,
    selfHosted: false,
    keyPage: 'https://app.netlify.com/user/applications#personal-access-tokens',
    async probe({ key }: { key: string; address: string | null }) {
      const [user, teams] = await Promise.all([
        get<{ full_name?: string; email?: string }>(key, '/user'),
        get<{ slug: string; name: string }[]>(key, '/accounts'),
      ]);
      return {
        identity: user.full_name || user.email || 'Netlify',
        places: teams.map((t) => ({ id: t.slug, name: t.name })),
      };
    },
  };
}
