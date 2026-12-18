import { describe, expect, it } from 'vitest';
import { neonBranches } from './branches.ts';

describe('database branches (C6, E5)', () => {
  it('creates a branch at 0.25 CU with its own password, and removes it', async () => {
    const calls: { method: string; url: string; body: unknown }[] = [];
    const branches = neonBranches({
      apiKey: 'k',
      pause: async () => undefined,
      fetch: async (url, init) => {
        const method = init?.method ?? 'GET';
        calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
        if (url.endsWith('/branches') && method === 'POST')
          return Response.json(
            {
              branch: { id: 'br-1' },
              endpoints: [{ host: 'ep-1.example.test' }],
              operations: [{ id: 'op-1' }],
              connection_uris: [
                {
                  connection_uri:
                    'postgresql://owner:parentpw@ep-1.example.test/app?sslmode=require',
                },
              ],
            },
            { status: 201 },
          );
        if (url.includes('/operations/'))
          return Response.json({ operation: { status: 'finished' } });
        if (url.endsWith('/reset_password'))
          return Response.json({ role: { password: 'branch/pw' }, operations: [] });
        if (method === 'DELETE')
          return new Response('{}', { status: url.endsWith('br-gone') ? 404 : 200 });
        return Response.json({});
      },
    });
    const made = await branches.create('db-1', '008-contact');
    expect(calls[0]!.body).toEqual({
      branch: { name: '008-contact' },
      endpoints: [
        { type: 'read_write', autoscaling_limit_min_cu: 0.25, autoscaling_limit_max_cu: 0.25 },
      ],
    });
    expect(
      calls.some((c) => c.url.endsWith('/projects/db-1/branches/br-1/roles/owner/reset_password')),
    ).toBe(true);
    expect(made.id).toBe('br-1');
    expect(made.host).toBe('ep-1.example.test');
    expect(made.connectionUri).not.toContain('parentpw');
    expect(decodeURIComponent(new URL(made.connectionUri).password)).toBe('branch/pw');
    await branches.remove('db-1', 'br-1');
    await branches.remove('db-1', 'br-gone');
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(2);
  });
});
