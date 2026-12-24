import { describe, expect, it } from 'vitest';
import { glitchtipTool, sentryTool, type Fetch } from './index.ts';

const access = { key: 'k', address: 'https://errors.example' };

/** Answers as the real server did on 2026-12-23 (specs/028b-error-tools/proofs/real-run.md). */
function server(answers: Record<string, unknown>) {
  const calls: string[] = [];
  const fetch: Fetch = async (url, init) => {
    const at = `${init!.method} ${url.replace('https://errors.example/api/0', '')}`;
    calls.push(at);
    const answer = answers[at];
    return typeof answer === 'number'
      ? Response.json({ detail: 'no' }, { status: answer })
      : answer === undefined
        ? Response.json({ detail: 'Not Found' }, { status: 404 })
        : Response.json(answer);
  };
  return { fetch, calls };
}
const ORG = { slug: 'studio', name: 'Studio' };
const reading = {
  'GET /': { auth: { scopes: ['org:read', 'project:write'] } },
  'GET /organizations/': [ORG],
  'GET /organizations/studio/teams/': [{ slug: 'web' }],
};

describe('the error trackers (028b)', () => {
  it('gives the teams a project can be put in (C1)', async () => {
    expect(await glitchtipTool(server(reading)).probe(access)).toEqual({
      identity: 'Studio',
      places: [{ id: 'main/studio/web', name: 'web' }],
    });
  });

  it('refuses a wrong key, a weak key and another site (C1)', async () => {
    for (const [answers, code] of [
      [{ 'GET /organizations/': 401 }, 'tool_key_refused'],
      [{ 'GET /organizations/': 403 }, 'tool_key_limited'],
      [{ ...reading, 'GET /': { auth: { scopes: ['org:read'] } } }, 'tool_key_limited'],
      [{}, 'tool_unreachable'],
      [{ 'GET /organizations/': { hello: 1 } }, 'tool_unreachable'],
    ] as const)
      await expect(glitchtipTool(server(answers)).probe(access)).rejects.toMatchObject({ code });
  });

  it('makes the project once, then takes it again (C2)', async () => {
    const project = { id: '7', slug: 'pono-shop' };
    const keys = [
      { isActive: false, dsn: { public: 'https://old@errors.example/7' } },
      { dsn: { public: 'https://abc@errors.example/7' } },
    ];
    const first = server({
      'POST /teams/studio/web/projects/': project,
      'GET /projects/studio/pono-shop/keys/': keys,
    });
    const input = { name: 'pono-shop', place: 'main/studio/web', domain: null, sender: null };
    expect(await glitchtipTool(first).opens.errors.open(access, input)).toEqual({
      values: { dsn: { value: 'https://abc@errors.example/7' } },
      page: 'https://errors.example/studio/issues?project=7',
    });
    const again = server({
      'GET /projects/studio/pono-shop/': project,
      'GET /projects/studio/pono-shop/keys/': keys,
    });
    await glitchtipTool(again).opens.errors.open(access, input);
    expect(again.calls.some((c) => c.startsWith('POST'))).toBe(false);
    await expect(
      glitchtipTool(server({ 'GET /projects/studio/pono-shop/': 403 })).opens.errors.open(
        access,
        input,
      ),
    ).rejects.toMatchObject({ code: 'tool_key_limited' });
  });

  it('reads both regions, and keeps the one that answers', async () => {
    const calls: string[] = [];
    const tool = sentryTool({
      fetch: async (url) => {
        calls.push(url);
        if (url.startsWith('https://us.')) return Response.json({}, { status: 403 });
        return Response.json(url.endsWith('/teams/') ? [{ slug: 'web', name: 'Web' }] : [ORG]);
      },
    });
    const { places } = await tool.probe({ key: 'k', address: null });
    expect(places).toEqual([{ id: 'de/studio/web', name: 'Web' }]);
    expect(calls).toContain('https://us.sentry.io/api/0/organizations/');
  });
});
