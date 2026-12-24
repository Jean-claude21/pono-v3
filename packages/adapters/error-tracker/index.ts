export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

interface Access {
  key: string;
  address: string | null;
}
interface Base {
  id: string;
  url: string;
}

const problem = (code: string, status: number) =>
  Object.assign(new Error(`error tracker: ${status}`), { code, status });

/**
 * One tracker as a tool: implements the tools' ToolHost. GlitchTip answers at Sentry's paths, so both
 * share this. A place is `base/organisation/team`.
 */
function trackerTool(options: {
  id: string;
  name: string;
  selfHosted: boolean;
  keyPage: string;
  bases(access: Access): Base[];
  page(access: Access, organisation: string, projectId: string): string;
  fetch: Fetch;
}) {
  async function call<T>(access: Access, base: Base, method: string, path: string, body?: unknown) {
    const response = await options.fetch(`${base.url}/api/0${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${access.key}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      signal: AbortSignal.timeout(15_000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = (await response.json().catch(() => null)) as T | null;
    if (response.ok && data) return data;
    if (response.status === 401) throw problem('tool_key_refused', 401);
    if (response.status === 403) throw problem('tool_key_limited', 403);
    throw problem('tool_unreachable', response.status);
  }

  async function placesAt(access: Access, base: Base) {
    const found = await call<{ slug: string; name: string }[]>(
      access,
      base,
      'GET',
      '/organizations/',
    );
    if (!Array.isArray(found)) throw problem('tool_unreachable', 200);
    const organisations = found.slice(0, 20);
    const teams = await Promise.all(
      organisations.map((o) =>
        call<{ slug: string; name?: string }[]>(
          access,
          base,
          'GET',
          `/organizations/${encodeURIComponent(o.slug)}/teams/`,
        ),
      ),
    );
    return {
      names: organisations.map((o) => o.name),
      places: organisations.flatMap((o, i) =>
        teams[i]!.map((team) => ({
          id: `${base.id}/${o.slug}/${team.slug}`,
          // The organisation is said with the account; it only tells teams apart when there are several.
          name:
            organisations.length > 1
              ? `${o.name} · ${team.name ?? team.slug}`
              : (team.name ?? team.slug),
        })),
      ),
    };
  }

  return {
    id: options.id,
    name: options.name,
    categories: ['errors'] as const,
    selfHosted: options.selfHosted,
    keyPage: options.keyPage,
    async probe(access: Access) {
      const bases = options.bases(access);
      if (options.selfHosted) {
        // GlitchTip says what the key may do: a weak one is refused now, not at the first project.
        const about = await call<{ auth?: { scopes?: string[] } | null }>(
          access,
          bases[0]!,
          'GET',
          '/',
        ).catch(() => null);
        const scopes = about?.auth?.scopes;
        if (scopes && !scopes.some((s) => s === 'project:write' || s === 'project:admin'))
          throw problem('tool_key_limited', 200);
      }
      const read = await Promise.allSettled(bases.map((base) => placesAt(access, base)));
      const known = read.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      // One region may refuse a person who only has the other.
      if (!known.length) throw (read[0] as PromiseRejectedResult).reason;
      return {
        identity: known.flatMap((k) => k.names).join(', ') || options.name,
        places: known.flatMap((k) => k.places),
      };
    },
    opens: {
      errors: {
        /** The project of this name, made only when it is not there yet: its history goes on. */
        async open(access: Access, input: { name: string; place: string }) {
          const [baseId, organisation, team] = input.place.split('/');
          const base = options.bases(access).find((b) => b.id === baseId);
          if (!base || !organisation || !team) throw problem('tool_unreachable', 0);
          const inside = `/projects/${encodeURIComponent(organisation)}`;
          const wanted = input.name.slice(0, 50);
          const project = await call<{ id: string | number; slug: string }>(
            access,
            base,
            'GET',
            `${inside}/${encodeURIComponent(wanted)}/`,
          ).catch((error: { status?: number }) => {
            if (error.status !== 404) throw error;
            return call<{ id: string | number; slug: string }>(
              access,
              base,
              'POST',
              `/teams/${encodeURIComponent(organisation)}/${encodeURIComponent(team)}/projects/`,
              { name: wanted, platform: 'node' },
            );
          });
          const keys = await call<{ isActive?: boolean; dsn?: { public?: string } }[]>(
            access,
            base,
            'GET',
            `${inside}/${encodeURIComponent(project.slug)}/keys/`,
          );
          const dsn = keys.find((k) => k.isActive !== false && k.dsn?.public)?.dsn?.public;
          if (!dsn) throw problem('tool_unreachable', 200);
          return {
            values: { dsn: { value: dsn } },
            page: options.page(access, organisation, String(project.id)),
          };
        },
      },
    },
  };
}

/** The person's own GlitchTip, online or at home. `fetch` must refuse private addresses. */
export const glitchtipTool = (options: { fetch: Fetch }) =>
  trackerTool({
    id: 'glitchtip',
    name: 'GlitchTip',
    selfHosted: true,
    keyPage: '/profile/auth-tokens/new',
    bases: ({ address }) => [{ id: 'main', url: address! }],
    page: ({ address }, organisation, id) =>
      `${address}/${encodeURIComponent(organisation)}/issues?project=${encodeURIComponent(id)}`,
    fetch: options.fetch,
  });

/** Sentry keeps an organisation in one of two regions, each with its own address. */
export const sentryTool = (options: { fetch?: Fetch } = {}) =>
  trackerTool({
    id: 'sentry',
    name: 'Sentry',
    selfHosted: false,
    keyPage: 'https://sentry.io/settings/account/api/auth-tokens/',
    bases: () => ['us', 'de'].map((id) => ({ id, url: `https://${id}.sentry.io` })),
    page: (_access, organisation, id) =>
      `https://${encodeURIComponent(organisation)}.sentry.io/issues/?project=${encodeURIComponent(id)}`,
    fetch: options.fetch ?? ((input, init) => fetch(input, init)),
  });
