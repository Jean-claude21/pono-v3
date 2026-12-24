import {
  ask,
  MEASURES,
  PAGES,
  problem,
  total,
  values,
  type Access,
  type Fetch,
  type Period,
  type Place,
} from './shared.ts';

interface Site {
  id: string;
  name: string;
  domain?: string | null;
}

/**
 * Umami as a tool: implements the tools' ToolHost. A place is `new/own` or `new/<team>` until the site
 * exists, then `site/<id>`. The key is one of Umami's, or `name` and `password` on two lines for the
 * versions that have no keys.
 */
function umami(options: {
  id: string;
  name: string;
  selfHosted: boolean;
  keyPage: string;
  api(access: Access): string;
  console(access: Access): string;
  send(access: Access): string;
  fetch: Fetch;
}) {
  async function open(access: Access) {
    const base = options.api(access);
    const [username, password] = access.key.split('\n');
    const key =
      password === undefined
        ? access.key
        : (
            await ask<{ token?: string }>(options.fetch, null, 'POST', `${base}/auth/login`, {
              username,
              password,
            })
          ).token;
    // A second factor answers without a session: only a key can pass there.
    if (!key) throw problem('tool_key_refused', 200);
    return <T>(method: string, path: string, body?: unknown) =>
      ask<T>(options.fetch, key, method, `${base}${path}`, body);
  }
  type Call = Awaited<ReturnType<typeof open>>;

  async function sitesOf(call: Call, team: string | null): Promise<Site[]> {
    const found = await call<{ data?: Site[] }>(
      'GET',
      `${team ? `/teams/${encodeURIComponent(team)}` : ''}/websites?pageSize=200`,
    );
    if (!Array.isArray(found.data)) throw problem('tool_unreachable', 200);
    return found.data;
  }
  const teamsOf = async (call: Call) => {
    const found = await call<{ data?: { id: string; name: string }[] } | { id: string }[]>(
      'GET',
      '/teams?pageSize=50',
    ).catch(() => ({ data: [] }));
    return ((Array.isArray(found) ? found : found.data) ?? []) as { id: string; name: string }[];
  };
  const asPlace = (site: Site): Place => ({
    id: `site/${site.id}`,
    name: site.domain && site.domain !== site.name ? `${site.name} · ${site.domain}` : site.name,
  });

  return {
    id: options.id,
    name: options.name,
    categories: ['audience'] as const,
    selfHosted: options.selfHosted,
    // Older versions have no key: the person's own name and password instead.
    signIn: options.selfHosted,
    keyPage: options.keyPage,
    async probe(access: Access): Promise<{ identity: string; places: Place[] }> {
      const call = await open(access);
      const [me, own, teams] = await Promise.all([
        call<{ username?: string; user?: { username?: string } }>('GET', '/me').catch(() => null),
        sitesOf(call, null),
        teamsOf(call),
      ]);
      const shared = await Promise.all(teams.map((t) => sitesOf(call, t.id).catch(() => [])));
      const sites = new Map([...own, ...shared.flat()].map((s) => [s.id, s]));
      return {
        identity: me?.user?.username ?? me?.username ?? '',
        places: [
          { id: 'new/own', name: '', fresh: true },
          ...teams.map((t) => ({ id: `new/${t.id}`, name: t.name, fresh: true })),
          ...[...sites.values()].map(asPlace),
        ],
      };
    },
    opens: {
      audience: {
        /** The site chosen, or the one of this name, made only when it is not there yet. */
        async open(access: Access, input: { name: string; place: string; domain: string | null }) {
          const call = await open(access);
          const [state, id] = input.place.split('/');
          if (!id || (state !== 'new' && state !== 'site')) throw problem('tool_unreachable', 0);
          const team = state === 'new' && id !== 'own' ? id : null;
          const site =
            state === 'site'
              ? await call<Site>('GET', `/websites/${encodeURIComponent(id)}`)
              : ((await sitesOf(call, team)).find((s) => s.name === input.name) ??
                (await call<Site>('POST', '/websites', {
                  name: input.name,
                  domain: input.domain ?? input.name,
                  ...(team ? { teamId: team } : {}),
                })));
          if (!site.id) throw problem('tool_unreachable', 200);
          return {
            place: asPlace(site),
            page: `${options.console(access)}/websites/${site.id}`,
            values: { to: { value: `umami ${options.send(access)} ${site.id}` } },
          };
        },
      },
    },
    audience: {
      measures: MEASURES,
      async read(access: Access, input: { place: string; now: Period; before: Period }) {
        const id = /^site\/([\w-]+)$/.exec(input.place)?.[1];
        if (!id) throw problem('tool_unreachable', 0);
        const call = await open(access);
        const at = ({ from, to }: Period) => `startAt=${+from}&endAt=${+to}`;
        const stats = async (period: Period) => {
          const s = await call<Record<string, unknown>>(
            'GET',
            `/websites/${id}/stats?${at(period)}`,
          );
          return values({
            visitors: total(s.visitors),
            pageviews: total(s.pageviews),
            visits: total(s.visits),
            bounces: total(s.bounces),
            seconds: total(s.totaltime),
          });
        };
        const pages = (type: string) =>
          call<{ x: string; y: number }[]>(
            'GET',
            `/websites/${id}/metrics?${at(input.now)}&type=${type}&limit=5`,
          );
        const [now, before, top] = await Promise.all([
          stats(input.now),
          stats(input.before),
          // Version 2 called it by another name.
          pages('path').catch((error: { status?: number }) => {
            if (error.status !== 400) throw error;
            return pages('url');
          }),
        ]);
        return {
          now,
          before,
          tops: [{ ...PAGES, rows: top.map((row) => ({ name: row.x, value: total(row.y) })) }],
        };
      },
    },
  };
}

/** The person's own Umami. `fetch` must refuse private addresses. */
export const umamiTool = (options: { fetch: Fetch }) =>
  umami({
    id: 'umami',
    name: 'Umami',
    selfHosted: true,
    keyPage: '/settings/api-keys',
    api: ({ address }) => `${address}/api`,
    console: ({ address }) => address!,
    send: ({ address }) => `${address}/api/send`,
    fetch: options.fetch,
  });

export const umamiCloudTool = (options: { fetch?: Fetch } = {}) =>
  umami({
    id: 'umami-cloud',
    name: 'Umami Cloud',
    selfHosted: false,
    keyPage: 'https://cloud.umami.is/settings/api-keys',
    api: () => 'https://api.umami.is/v1',
    console: () => 'https://cloud.umami.is',
    send: () => 'https://gateway.umami.is/api/send',
    fetch: options.fetch ?? ((input, init) => fetch(input, init)),
  });
