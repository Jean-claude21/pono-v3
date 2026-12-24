import type { Fetch } from './index.ts';

const API = 'https://api.resend.com';

const problem = (code: string, status: number) =>
  Object.assign(new Error(`mail host: ${status}`), { code });

/**
 * The person's own Resend account, as an e-mail tool: implements the tools' ToolHost. The account's
 * key stays with Pono; each project gets a key that only sends, from one domain.
 */
export function resendTool(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  async function call<T>(key: string, method: string, path: string, body?: unknown): Promise<T> {
    const response = await http(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(15_000),
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = (await response.json().catch(() => ({}))) as T & {
      name?: string;
      message?: string;
    };
    if (response.ok) return data;
    if (data.name === 'restricted_api_key') throw problem('tool_key_limited', response.status);
    if ([401, 403].includes(response.status) || /api key is invalid/i.test(data.message ?? ''))
      throw problem('tool_key_refused', response.status);
    throw Object.assign(problem('tool_unreachable', response.status), { status: response.status });
  }
  return {
    id: 'resend',
    name: 'Resend',
    categories: ['email'] as const,
    selfHosted: false,
    /** What an agent may read, through Pono (spec 038f): the state of the project's own domain. */
    agent: {
      address: 'https://mcp.resend.com/mcp',
      tools: [
        {
          name: 'email_domain',
          reads: 'domain',
          needs: 'place' as const,
          description:
            "The state of the domain this project's e-mails are sent from, with its DNS records. Read only.",
          inputSchema: { type: 'object', properties: {} },
          remote: (_args: Record<string, unknown>, { place }: { place: string | null }) => ({
            name: 'get-domain',
            arguments: { id: place },
          }),
        },
      ],
    },
    keyPage: 'https://resend.com/api-keys',
    async probe({ key }: { key: string; address: string | null }) {
      const { data = [] } = await call<{ data?: { id: string; name: string; status: string }[] }>(
        key,
        'GET',
        '/domains',
      );
      const places = data
        .filter((d) => d.status === 'verified')
        .map((d) => ({ id: d.id, name: d.name }));
      return { identity: places.map((p) => p.name).join(', ') || 'Resend', places };
    },
    opens: {
      /** A key that only sends, from one domain, made and removed with the choice. */
      email: {
        async open(
          { key }: { key: string; address: string | null },
          input: { name: string; place: string; sender: string | null },
        ) {
          const made = await call<{ id: string; token: string }>(key, 'POST', '/api-keys', {
            name: input.name.slice(0, 50),
            permission: 'sending_access',
            domain_id: input.place,
          });
          return {
            issuedId: made.id,
            values: {
              key: { value: made.token, host: 'api.resend.com' },
              sender: { value: input.sender ?? '' },
            },
          };
        },
        async close({ key }: { key: string; address: string | null }, id: string) {
          await call(key, 'DELETE', `/api-keys/${encodeURIComponent(id)}`).catch((error) => {
            if ((error as { status?: number }).status !== 404) throw error;
          });
        },
      },
    },
  };
}
