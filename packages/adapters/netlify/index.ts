import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.netlify.com/api/v1';

const GUIDES = [
  'functions',
  'edge-functions',
  'config',
  'frameworks',
  'forms',
  'caching',
  'deploy',
];

interface Access {
  key: string;
  address: string | null;
}

const problem = (code: string, status: number, said = '') =>
  Object.assign(new Error(`hosting: ${status}`), { code, status, said });

/** Where a whole domain leads when its manager cannot copy a name (read in the docs, 2026-12-23). */
const LOAD_BALANCER = '75.2.60.5';

/** The person's Netlify account, as a hosting tool: implements the tools' ToolHost. */
export function netlifyTool(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  async function call<T>(key: string, method: string, path: string, body?: unknown): Promise<T> {
    const response = await http(`${API}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${key}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      signal: AbortSignal.timeout(20_000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (response.status === 401) throw problem('tool_key_refused', 401);
    if (response.status === 403) throw problem('tool_key_limited', 403);
    if (!response.ok)
      throw problem(
        'tool_unreachable',
        response.status,
        (await response.text().catch(() => '')).slice(0, 500),
      );
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
  const get = <T>(key: string, path: string) => call<T>(key, 'GET', path);
  const gone = (error: { status?: number }) => {
    if (error.status !== 404) throw error;
  };

  const refusedDomain = (error: { said?: string }): never => {
    if (/must be unique/i.test(error.said ?? '')) throw problem('domain_taken', 422);
    if (/times per hour/i.test(error.said ?? '')) throw problem('domain_later', 422);
    throw error;
  };

  /** Sites (spec 025), proven on 2026-12-22: linking the repository starts the first build. */
  const sites = {
    needs: ['netlify.toml'],
    async key({ key }: Access) {
      const made = await call<{ id: string; public_key: string }>(key, 'POST', '/deploy_keys');
      return { id: made.id, publicKey: made.public_key };
    },
    async create({ key }: Access, input: { name: string; place: string }) {
      const made = await call<{ id: string; ssl_url: string }>(
        key,
        'POST',
        `/${encodeURIComponent(input.place)}/sites`,
        { name: input.name },
      );
      return { id: made.id, address: made.ssl_url };
    },
    async variables(
      { key }: Access,
      id: string,
      values: Readonly<Record<string, string>>,
      removed: readonly string[],
    ) {
      const { account_slug: team } = await get<{ account_slug: string }>(key, `/sites/${id}`);
      const at = (name = '') =>
        `/accounts/${encodeURIComponent(team)}/env${name && `/${encodeURIComponent(name)}`}?site_id=${id}`;
      const known = new Set((await get<{ key: string }[]>(key, at())).map((v) => v.key));
      const variable = (name: string) => ({
        key: name,
        values: [{ value: values[name], context: 'all' }],
      });
      const fresh = Object.keys(values).filter((name) => !known.has(name));
      if (fresh.length) await call(key, 'POST', at(), fresh.map(variable));
      for (const name of Object.keys(values))
        if (known.has(name)) await call(key, 'PUT', at(name), variable(name));
      for (const name of removed)
        if (known.has(name)) await call(key, 'DELETE', at(name)).catch(gone);
    },
    async deploy(
      { key }: Access,
      id: string,
      input: { keyId: string; repository: { provider: string; path: string; branch: string } },
    ) {
      const site = await get<{ build_settings?: { repo_branch?: string } | null }>(
        key,
        `/sites/${id}`,
      );
      if (!site.build_settings?.repo_branch) {
        await call(key, 'PATCH', `/sites/${id}`, {
          repo: {
            provider: input.repository.provider,
            repo_path: input.repository.path,
            repo_branch: input.repository.branch,
            deploy_key_id: input.keyId,
            cmd: 'npm run build',
            dir: 'dist/client',
            functions_dir: 'netlify/functions',
          },
        });
        const [first] = await get<{ id: string }[]>(key, `/sites/${id}/deploys?per_page=1`);
        if (first) return first.id;
      }
      const build = await call<{ deploy_id: string }>(key, 'POST', `/sites/${id}/builds`, {});
      return build.deploy_id;
    },
    /** The host serves the files it kept: nothing is built. */
    async back({ key }: Access, id: string, to: { deploy: string }) {
      const served = await call<{ id: string }>(
        key,
        'POST',
        `/sites/${id}/deploys/${encodeURIComponent(to.deploy)}/restore`,
      );
      return served.id;
    },
    async state({ key }: Access, id: string, deploy: string) {
      const read = await get<{
        state: string;
        commit_ref: string | null;
        error_message: string | null;
      }>(key, `/sites/${id}/deploys/${deploy}`);
      return {
        state:
          read.state === 'ready'
            ? ('ready' as const)
            : ['error', 'rejected', 'canceled'].includes(read.state)
              ? ('failed' as const)
              : ('building' as const),
        commit: read.commit_ref ?? null,
        reason: read.error_message ?? null,
      };
    },
    notices: {
      async ask({ key }: Access, id: string, to: { url: string; secret: string }) {
        for (const event of ['deploy_created', 'deploy_failed'])
          await call(key, 'POST', `/hooks?site_id=${id}`, {
            type: 'url',
            event,
            data: { url: to.url, signature_secret: to.secret },
          });
      },
      /** A signed token over the body's fingerprint. */
      genuine(body: string, headers: Headers, secret: string) {
        const [head = '', payload = '', signature = ''] = (
          headers.get('x-webhook-signature') ?? ''
        ).split('.');
        const said = Buffer.from(signature, 'base64url');
        const own = createHmac('sha256', secret).update(`${head}.${payload}`).digest();
        if (said.length !== own.length || !timingSafeEqual(said, own)) return false;
        try {
          const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
            sha256?: string;
          };
          return claims.sha256 === createHash('sha256').update(body).digest('hex');
        } catch {
          return false;
        }
      },
    },
    /**
     * The person's own domain (spec 029). The host allows three changes of domain an hour, so what is
     * already right is never written again.
     */
    domains: {
      async records(
        { key }: Access,
        id: string,
        { names, zone }: { names: readonly string[]; zone: string },
      ) {
        const { name: site } = await get<{ name: string }>(key, `/sites/${id}`);
        return names.map((name) =>
          name === zone
            ? { type: 'A' as const, name, value: LOAD_BALANCER }
            : { type: 'CNAME' as const, name, value: `${site}.netlify.app` },
        );
      },
      async set({ key }: Access, id: string, { names }: { names: readonly string[] }) {
        const [main, ...others] = names;
        const site = await get<{ custom_domain: string | null; domain_aliases?: string[] | null }>(
          key,
          `/sites/${id}`,
        );
        if (site.custom_domain === main && others.every((o) => site.domain_aliases?.includes(o)))
          return;
        await call(key, 'PATCH', `/sites/${id}`, {
          custom_domain: main,
          domain_aliases: others,
        }).catch(refusedDomain);
      },
      async secure({ key }: Access, id: string, names: readonly string[]) {
        const has = await get<{ domains?: string[] } | null>(key, `/sites/${id}/ssl`);
        if (names.every((name) => has?.domains?.includes(name))) return true;
        // Accepted is not issued: while the host still reads the former DNS, nothing comes of it.
        await call(key, 'POST', `/sites/${id}/ssl`);
        return false;
      },
      async clear({ key }: Access, id: string) {
        const site = await get<{ custom_domain: string | null }>(key, `/sites/${id}`);
        if (site.custom_domain)
          await call(key, 'PATCH', `/sites/${id}`, {
            custom_domain: null,
            domain_aliases: [],
          }).catch(refusedDomain);
      },
    },
    async remove({ key }: Access, made: { id: string | null; keyId: string | null }) {
      if (made.id) await call(key, 'DELETE', `/sites/${made.id}`).catch(gone);
      if (made.keyId) await call(key, 'DELETE', `/deploy_keys/${made.keyId}`).catch(gone);
    },
  };

  return {
    sites,
    id: 'netlify',
    name: 'Netlify',
    categories: ['hosting'] as const,
    selfHosted: false,
    /** What an agent may read, through Pono (spec 038f): the official guides for its code. */
    agent: {
      address: 'https://netlify-mcp.netlify.app/mcp',
      tools: [
        {
          name: 'hosting_guide',
          reads: 'guide',
          description:
            "Netlify's own guide on one subject, to read before writing code that depends on this host.",
          inputSchema: {
            type: 'object',
            properties: { subject: { type: 'string', enum: GUIDES } },
            required: ['subject'],
          },
          remote: (args: Record<string, unknown>) =>
            GUIDES.includes(String(args.subject))
              ? {
                  name: 'get-netlify-coding-context',
                  arguments: { creationType: `netlify-${String(args.subject)}` },
                }
              : null,
        },
      ],
    },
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
