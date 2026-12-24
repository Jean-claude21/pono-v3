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

interface Project {
  id: number;
  name: string;
  api_token?: string;
  cookieless_server_hash_mode?: number | null;
}
const REGIONS = [
  { id: 'eu', url: 'https://eu.posthog.com', send: 'https://eu.i.posthog.com/i/v0/e/' },
  { id: 'us', url: 'https://us.posthog.com', send: 'https://us.i.posthog.com/i/v0/e/' },
];
/** PostHog's own word for « counts visits without a cookie, with sessions ». */
const COOKIELESS = 2;

/** ClickHouse's date, in UTC. */
const at = (date: Date) =>
  `toDateTime('${date.toISOString().slice(0, 19).replace('T', ' ')}', 'UTC')`;

/**
 * PostHog as a tool: implements the tools' ToolHost. A place is `region/project`, chosen by the person;
 * several applications may share it, so each visit carries the name of its application and only those are
 * read.
 */
export function posthogTool(options: { fetch?: Fetch } = {}) {
  const fetcher: Fetch = options.fetch ?? ((input, init) => fetch(input, init));
  const regionOf = (place: string) => {
    const [region, project] = place.split('/');
    const found = REGIONS.find((r) => r.id === region);
    if (!found || !/^\d+$/.test(project ?? '')) throw problem('tool_unreachable', 0);
    return { ...found, project: project! };
  };
  const query = async (access: Access, place: string, sql: string) => {
    const { url, project } = regionOf(place);
    const answer = await ask<{ results?: unknown[][] }>(
      fetcher,
      access.key,
      'POST',
      `${url}/api/projects/${project}/query/`,
      { query: { kind: 'HogQLQuery', query: sql } },
    );
    if (!Array.isArray(answer.results)) throw problem('tool_unreachable', 200);
    return answer.results;
  };

  return {
    id: 'posthog',
    name: 'PostHog',
    categories: ['audience'] as const,
    selfHosted: false,
    keyPage: 'https://app.posthog.com/settings/user-api-keys',
    async probe(access: Access): Promise<{ identity: string; places: Place[] }> {
      const read = await Promise.allSettled(
        REGIONS.map((r) =>
          ask<{ results?: Project[] }>(
            fetcher,
            access.key,
            'GET',
            `${r.url}/api/projects/?limit=100`,
          ),
        ),
      );
      const known = read.flatMap((r, i) =>
        r.status === 'fulfilled' && Array.isArray(r.value.results)
          ? [{ region: REGIONS[i]!, projects: r.value.results }]
          : [],
      );
      if (!known.length) {
        // A key lives in one region: the other always refuses it.
        const reasons = read.flatMap((r) =>
          r.status === 'rejected' ? [r.reason as { code?: string }] : [],
        );
        throw (
          reasons.find((r) => r.code === 'tool_key_limited') ??
          reasons.find((r) => r.code !== 'tool_key_refused') ??
          reasons[0] ??
          problem('tool_unreachable', 200)
        );
      }
      const places = known.flatMap(({ region, projects }) =>
        projects.map((p) => ({ id: `${region.id}/${p.id}`, name: p.name })),
      );
      // A key that cannot read figures is refused now, not once the site is online.
      if (places[0]) await query(access, places[0].id, 'select 1');
      return { identity: known.map((k) => k.region.id.toUpperCase()).join(', '), places };
    },
    opens: {
      audience: {
        async open(access: Access, input: { name: string; place: string; domain: string | null }) {
          const { url, send, project } = regionOf(input.place);
          const path = `${url}/api/projects/${project}/`;
          const found = await ask<Project>(fetcher, access.key, 'GET', path);
          // Off, PostHog throws these visits away without a word.
          if (!found.cookieless_server_hash_mode)
            await ask(fetcher, access.key, 'PATCH', path, {
              cookieless_server_hash_mode: COOKIELESS,
            });
          if (!found.api_token) throw problem('tool_unreachable', 200);
          return {
            place: { id: input.place, name: found.name },
            page: `${url}/project/${project}/web`,
            values: { to: { value: `posthog ${send} ${found.api_token} ${input.name}` } },
          };
        },
      },
    },
    audience: {
      // Without a cookie, the same person counts again the next day there: the name says it.
      measures: MEASURES.map((m) =>
        m.key === 'visitors'
          ? { ...m, name: { fr: 'Visiteurs, comptés par jour', en: 'Visitors, counted by day' } }
          : m,
      ),
      async read(
        access: Access,
        input: { name: string; place: string; now: Period; before: Period },
      ) {
        if (!/^[a-z0-9-]+$/.test(input.name)) throw problem('tool_unreachable', 0);
        const where = ({ from, to }: Period) =>
          `event = '$pageview' and properties.pono_site = '${input.name}' and timestamp >= ${at(from)} and timestamp < ${at(to)}`;
        const stats = async (period: Period) => {
          const [row] = await query(
            access,
            input.place,
            `select uniq(who), sum(views), count(), countIf(views = 1), sum(seconds) from (
               select any(distinct_id) as who, count() as views,
                 dateDiff('second', min(timestamp), max(timestamp)) as seconds
               from events where ${where(period)} group by properties.$session_id)`,
          );
          const [visitors, pageviews, visits, bounces, seconds] = (row ?? []).map((v) => v ?? 0);
          return values({
            visitors: total(visitors),
            pageviews: total(pageviews),
            visits: total(visits),
            bounces: total(bounces),
            seconds: total(seconds),
          });
        };
        const [now, before, top] = await Promise.all([
          stats(input.now),
          stats(input.before),
          query(
            access,
            input.place,
            `select properties.$pathname as page, count() as views from events
             where ${where(input.now)} group by page order by views desc limit 5`,
          ),
        ]);
        return {
          now,
          before,
          tops: [
            {
              ...PAGES,
              rows: top.map(([name, views]) => ({ name: String(name), value: total(views) })),
            },
          ],
        };
      },
    },
  };
}
