import { describe, expect, it } from 'vitest';
import { neonDatabases } from './index.ts';
import { neonTool } from './tool.ts';

describe('taking a database from Pono (030)', () => {
  it('offers it, accepts it in the organisation, and tells a refusal apart', async () => {
    const calls: unknown[] = [];
    let status = 204;
    const answer = async (url: string, init?: RequestInit) => {
      calls.push([init?.method ?? 'GET', url.split('/v2')[1], init?.body ?? null]);
      if (init?.method === 'POST') return Response.json({ id: 'tr-1' }, { status: 201 });
      if (init?.method === 'PUT') return new Response(null, { status });
      return Response.json({ project: { org_id: 'org-1' } });
    };
    const { databases } = neonTool({ fetch: answer });
    const access = { key: 'k' };
    const offer = await neonDatabases({
      apiKey: 'p',
      orgId: 'o',
      region: 'r',
      fetch: answer,
    }).offer('db');
    const input = { id: 'db', offer, place: 'org-1' };
    await databases.accept(access, input);
    expect(calls).toEqual([
      ['POST', '/projects/db/transfer_requests', '{"ttl_seconds":3600}'],
      ['PUT', '/projects/db/transfer_requests/tr-1', '{"org_id":"org-1"}'],
    ]);
    for (const [refusal, code] of [
      [406, 'database_not_allowed'],
      [401, 'tool_key_refused'],
      [423, 'tool_unreachable'],
    ] as const) {
      status = refusal;
      await expect(databases.accept(access, input)).rejects.toMatchObject({ code });
    }
    expect(await databases.has(access, { id: 'db', place: 'org-1' })).toBe(true);
    expect(await databases.has(access, { id: 'db', place: 'org-2' })).toBe(false);
  });
});

describe('the database account (038d)', () => {
  it('gives its organisations, or why not', async () => {
    const tool = (status: number, body: unknown) =>
      neonTool({ fetch: async () => Response.json(body, { status }) });
    const access = { key: 'k', address: null };
    expect(
      await tool(200, { organizations: [{ id: 'org-1', name: 'Studio' }] }).probe(access),
    ).toEqual({ identity: 'Studio', places: [{ id: 'org-1', name: 'Studio' }] });
    await expect(tool(401, {}).probe(access)).rejects.toMatchObject({ code: 'tool_key_refused' });
  });
});
