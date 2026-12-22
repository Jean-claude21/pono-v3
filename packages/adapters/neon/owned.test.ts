import { afterEach, describe, expect, it, vi } from 'vitest';
import { ownedBranches, ownedDatabases } from './owned.ts';

describe("each project's databases with the key of their account (038d, C7)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the person's key and organisation for their projects, Pono's for the others", async () => {
    const calls: [string, string, string | undefined][] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const org = init.body
        ? (JSON.parse(String(init.body)) as { project?: { org_id: string } }).project?.org_id
        : undefined;
      calls.push([init.method ?? 'GET', new Headers(init.headers).get('authorization')!, org]);
      return Response.json(
        {
          project: { id: 'db', region_id: 'r' },
          connection_uris: [{ connection_uri: 'postgres://x' }],
        },
        { status: init.method === 'POST' ? 201 : 200 },
      );
    });
    const accessOf = async (of: { projectId: string } | { databaseId: string }) =>
      Object.values(of)[0] === 'own' ? { key: 'hers', place: 'org-hers' } : null;
    const databases = ownedDatabases({ apiKey: 'pono', orgId: 'org-pono', region: 'r' }, accessOf);
    await databases.create('a', 'own');
    await databases.create('b', 'other');
    await databases.delete('own');
    await databases.delete('other');
    await ownedBranches({ apiKey: 'pono' }, accessOf).remove('own', 'br');
    expect(calls).toEqual([
      ['POST', 'Bearer hers', 'org-hers'],
      ['POST', 'Bearer pono', 'org-pono'],
      ['DELETE', 'Bearer hers', undefined],
      ['DELETE', 'Bearer pono', undefined],
      ['DELETE', 'Bearer hers', undefined],
    ]);
  });
});
