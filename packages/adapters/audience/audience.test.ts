import { describe, expect, it } from 'vitest';
import { posthogTool, umamiCloudTool, umamiTool, type Fetch } from './index.ts';

interface Call {
  at: string;
  key: string | null;
  body: unknown;
}
/** Answers as the real server did on 2026-12-24 (specs/041-measures/proofs/real-run.md). */
function server(answers: Record<string, unknown>) {
  const calls: Call[] = [];
  const fetch: Fetch = async (url, init) => {
    const at = `${init!.method} ${url.replace(/^https:\/\/[^/]+/, '')}`;
    calls.push({
      at,
      key: (init!.headers as Record<string, string>).authorization ?? null,
      body: init!.body ? (JSON.parse(String(init!.body)) as unknown) : null,
    });
    const found = Object.entries(answers).find(([path]) => at.startsWith(path))?.[1];
    const answer =
      typeof found === 'function' ? (found as (c: Call) => unknown)(calls.at(-1)!) : found;
    return typeof answer === 'number'
      ? Response.json({ error: 'no' }, { status: answer })
      : answer === undefined
        ? Response.json({ error: 'not found' }, { status: 404 })
        : Response.json(answer);
  };
  return { fetch, calls };
}
const at = (day: number) => new Date(Date.UTC(2026, 11, day));
const now = { from: at(17), to: at(24) };
const before = { from: at(10), to: at(17) };
const access = { key: 'ana\npw', address: 'https://stats.example' };
const other = { id: 'w-other', name: 'Other', domain: 'other.example' };
const mine = { id: 'w1', name: 'pono-shop', domain: 'shop.example' };
const reading = {
  'POST /api/auth/login': { token: 'session' },
  'GET /api/me': { user: { username: 'ana' } },
  'GET /api/teams?': { data: [{ id: 't1', name: 'Studio' }] },
  'GET /api/teams/t1/websites': { data: [] },
  'GET /api/websites?': { data: [other] },
};
const totals = { visitors: 3, pageviews: 8, visits: 4, bounces: 1, totaltime: 200 };

describe('Umami as the audience tool (041)', () => {
  it('signs in by name and password, or by key, and gives where a site can go (C1)', async () => {
    const { fetch, calls } = server(reading);
    expect(await umamiTool({ fetch }).probe(access)).toEqual({
      identity: 'ana',
      places: [
        { id: 'new/own', name: '', fresh: true },
        { id: 'new/t1', name: 'Studio', fresh: true },
        { id: 'site/w-other', name: 'Other · other.example' },
      ],
    });
    expect(calls[0]!.body).toEqual({ username: 'ana', password: 'pw' });
    expect(calls.slice(1).every((c) => c.key === 'Bearer session')).toBe(true);
    const keyed = server(reading);
    await umamiTool(keyed).probe({ ...access, key: 'umami_1' });
    expect(keyed.calls.every((c) => c.key === 'Bearer umami_1')).toBe(true);
    const cloud = server({
      'GET /v1/me': {},
      'GET /v1/teams': { data: [] },
      'GET /v1/websites': { data: [] },
    });
    expect((await umamiCloudTool(cloud).probe({ key: 'k', address: null })).places).toHaveLength(1);
  });

  it('says why it refuses (C1)', async () => {
    for (const [answers, code] of [
      [{ ...reading, 'POST /api/auth/login': 401 }, 'tool_key_refused'],
      // A second factor is asked: no session comes back.
      [{ ...reading, 'POST /api/auth/login': { twoFactorRequired: true } }, 'tool_key_refused'],
      [{ ...reading, 'GET /api/websites?': 403 }, 'tool_key_limited'],
      [{ ...reading, 'GET /api/websites?': { hello: 1 } }, 'tool_unreachable'],
      [{}, 'tool_unreachable'],
    ] as const)
      await expect(umamiTool(server(answers)).probe(access)).rejects.toMatchObject({ code });
  });

  it('makes the site once, takes it again, or takes the one chosen (C2)', async () => {
    const input = { name: 'pono-shop', place: 'new/own', domain: null, sender: null };
    const made = server({ ...reading, 'POST /api/websites': mine });
    const site = {
      place: { id: 'site/w1', name: 'pono-shop · shop.example' },
      page: 'https://stats.example/websites/w1',
      values: { to: { value: 'umami https://stats.example/api/send w1' } },
    };
    expect(await umamiTool(made).opens.audience.open(access, input)).toEqual(site);
    expect(made.calls.at(-1)!.body).toEqual({ name: 'pono-shop', domain: 'pono-shop' });
    const known = server({ ...reading, 'GET /api/websites?': { data: [other, mine] } });
    expect(await umamiTool(known).opens.audience.open(access, input)).toEqual(site);
    expect(known.calls.some((c) => c.at === 'POST /api/websites')).toBe(false);
    const chosen = server({ ...reading, 'GET /api/websites/w-other': other });
    expect(
      (await umamiTool(chosen).opens.audience.open(access, { ...input, place: 'site/w-other' }))
        .values.to.value,
    ).toBe('umami https://stats.example/api/send w-other');
  });

  it('gives the figures of this site alone, on both periods (C2, C5)', async () => {
    const { fetch, calls } = server({
      ...reading,
      'GET /api/websites/w1/stats': ({ at: path }: Call) =>
        path.includes(`startAt=${+now.from}&endAt=${+now.to}`)
          ? totals
          : // Version 2 wrapped each total.
            Object.fromEntries(Object.keys(totals).map((k) => [k, { value: 0, prev: 9 }])),
      'GET /api/websites/w1/metrics': ({ at: path }: Call) =>
        path.includes('type=path') ? 400 : [{ x: '/menu', y: 5 }],
    });
    const read = await umamiTool({ fetch }).audience.read(access, {
      place: 'site/w1',
      now,
      before,
    });
    expect(read.now).toEqual({ visitors: 3, pageviews: 8, bounce: 0.25, duration: 50 });
    // Nobody came: no visit to share out, so no figure rather than a zero (C6).
    expect(read.before).toEqual({ visitors: 0, pageviews: 0, bounce: null, duration: null });
    expect(read.tops[0]!.rows).toEqual([{ name: '/menu', value: 5 }]);
    expect(
      calls.filter((c) => c.at.includes('/websites/')).every((c) => c.at.includes('/w1/')),
    ).toBe(true);
  });

  it('never makes a zero of an answer without figures (C6)', async () => {
    const read = (stats: unknown) =>
      umamiTool(
        server({
          ...reading,
          'GET /api/websites/w1/stats': stats,
          'GET /api/websites/w1/metrics': [],
        }),
      ).audience.read(access, { place: 'site/w1', now, before });
    for (const stats of [{}, { ...totals, visitors: null }, 500])
      await expect(read(stats)).rejects.toMatchObject({ code: 'tool_unreachable' });
  });
});

describe('PostHog as the audience tool (041)', () => {
  const key = { key: 'phx', address: null };
  const project = { id: 7, name: 'Shop', api_token: 'phc_1', cookieless_server_hash_mode: 0 };
  /** The key is one of the European region. */
  const region = (answers: Record<string, unknown>) => {
    const eu = server(answers);
    const fetch: Fetch = (url, init) =>
      url.startsWith('https://us.')
        ? Promise.resolve(Response.json({}, { status: 401 }))
        : eu.fetch(url, init);
    return { fetch, calls: eu.calls };
  };

  it('finds the region of the key and refuses one that reads no figure (C1)', async () => {
    const answers = {
      'GET /api/projects/?': { results: [project] },
      'POST /api/projects/7/query/': { results: [[1]] },
    };
    expect(await posthogTool(region(answers)).probe(key)).toEqual({
      identity: 'EU',
      places: [{ id: 'eu/7', name: 'Shop' }],
    });
    for (const [more, code] of [
      [{ 'GET /api/projects/?': 401 }, 'tool_key_refused'],
      [{ 'GET /api/projects/?': 403 }, 'tool_key_limited'],
      [{ 'POST /api/projects/7/query/': 403 }, 'tool_key_limited'],
    ] as const)
      await expect(posthogTool(region({ ...answers, ...more })).probe(key)).rejects.toMatchObject({
        code,
      });
  });

  it('turns on the count without a cookie, or the visits would be lost (C3, C4)', async () => {
    const input = { name: 'pono-shop', place: 'eu/7', domain: null, sender: null };
    const off = region({ 'GET /api/projects/7/': project, 'PATCH /api/projects/7/': project });
    expect(await posthogTool(off).opens.audience.open(key, input)).toMatchObject({
      values: { to: { value: 'posthog https://eu.i.posthog.com/i/v0/e/ phc_1 pono-shop' } },
    });
    expect(off.calls.at(-1)!.body).toEqual({ cookieless_server_hash_mode: 2 });
    const on = region({ 'GET /api/projects/7/': { ...project, cookieless_server_hash_mode: 1 } });
    await posthogTool(on).opens.audience.open(key, input);
    expect(on.calls).toHaveLength(1);
  });

  it('reads the visits of this application alone, among those of the project (C2, C5)', async () => {
    const answers = {
      'POST /api/projects/7/query/': ({ body }: Call) => {
        const { query } = (body as { query: { query: string } }).query;
        if (query.includes('$pathname')) return { results: [['/menu', 5]] };
        return query.includes("timestamp >= toDateTime('2026-12-17 00:00:00'")
          ? { results: [[3, 8, 4, 1, 200]] }
          : { results: [[0, null, 0, 0, null]] };
      },
    };
    const { fetch, calls } = region(answers);
    const input = { name: 'pono-shop', place: 'eu/7', now, before };
    const read = await posthogTool({ fetch }).audience.read(key, input);
    expect(read.now).toEqual({ visitors: 3, pageviews: 8, bounce: 0.25, duration: 50 });
    expect(read.before).toMatchObject({ visitors: 0, bounce: null });
    for (const { body } of calls)
      expect(JSON.stringify(body)).toContain("properties.pono_site = 'pono-shop'");
    await expect(
      posthogTool({ fetch }).audience.read(key, { ...input, name: "x' or 1=1" }),
    ).rejects.toMatchObject({ code: 'tool_unreachable' });
  });
});
