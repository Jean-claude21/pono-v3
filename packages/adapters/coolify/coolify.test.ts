import { createPrivateKey, createPublicKey } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { coolifyTool, sshKeyPair } from './index.ts';

const access = { key: 'k', address: 'https://host.example' };
const tool = (status: number, body: string) =>
  coolifyTool({ fetch: async () => new Response(body, { status }) });

describe("the person's own server (038d)", () => {
  it('gives its team and its servers, at the address given', async () => {
    const asked: string[] = [];
    const probe = await coolifyTool({
      fetch: async (url) => {
        asked.push(url);
        return Response.json(
          url.endsWith('/servers')
            ? [{ uuid: 's1', name: 'main', ip: '10.0.0.1' }]
            : { id: 0, name: 'Studio' },
        );
      },
    }).probe(access);
    expect(probe).toEqual({ identity: 'Studio', places: [{ id: 's1', name: 'main' }] });
    expect(asked.every((u) => u.startsWith('https://host.example/api/v1/'))).toBe(true);
  });

  it('says each failure as it is (C1)', async () => {
    for (const [status, body, code] of [
      [401, '{"message":"Unauthenticated."}', 'tool_key_refused'],
      [403, '{"message":"Missing required permissions: read"}', 'tool_key_limited'],
      [403, '{"success":true,"message":"API is disabled."}', 'tool_api_off'],
      [200, '<html>another site</html>', 'tool_unreachable'],
      [404, '', 'tool_unreachable'],
    ] as const)
      await expect(tool(status, body).probe(access), body).rejects.toMatchObject({ code });
  });
});

describe('sites on the own server (025)', () => {
  function server(answer: (at: string) => unknown) {
    const calls: { at: string; body: Record<string, unknown> }[] = [];
    const { sites } = coolifyTool({
      pause: async () => undefined,
      fetch: async (url, init) => {
        const at = `${init?.method} ${url.replace('https://host.example/api/v1', '')}`;
        calls.push({ at, body: init?.body ? JSON.parse(String(init.body)) : {} });
        const said = answer(at);
        return said === undefined
          ? Response.json({ message: 'Not found.' }, { status: 404 })
          : Response.json(said);
      },
    });
    return { sites, calls };
  }
  const input = {
    name: 'pono-x',
    place: 's1',
    keyId: 'k1',
    repository: { ssh: 'git@code.example:a/b.git', branch: 'staging' },
  };

  it('makes a key Git understands, its two halves together', async () => {
    const { privateKey, publicKey } = await sshKeyPair();
    const wire = Buffer.from(publicKey.split(' ')[1]!, 'base64');
    const fields: Buffer[] = [];
    for (let i = 0; i < wire.length;) {
      const size = wire.readUInt32BE(i);
      fields.push(wire.subarray(i + 4, i + 4 + size));
      i += 4 + size;
    }
    const { n, e } = createPublicKey(createPrivateKey(privateKey)).export({ format: 'jwk' });
    expect(fields[0]!.toString()).toBe('ssh-rsa');
    expect(fields[1]).toEqual(Buffer.from(e!, 'base64url'));
    // A leading zero keeps the number positive.
    expect(fields[2]).toEqual(Buffer.concat([Buffer.from([0]), Buffer.from(n!, 'base64url')]));
  });

  it('makes a project with one application, and leaves nothing behind when refused (C5)', async () => {
    const good = server((at) =>
      at === 'POST /projects' ? { uuid: 'p1' } : { uuid: 'a1', domains: 'https://a.example' },
    );
    expect(await good.sites.create(access, input)).toEqual({
      id: 'p1/a1',
      address: 'https://a.example',
    });
    expect(good.calls[1]!.body).toMatchObject({
      git_branch: 'staging',
      build_pack: 'dockerfile',
      is_auto_deploy_enabled: false,
      instant_deploy: false,
    });
    const bad = server((at) => (at.includes('/projects') ? { uuid: 'p1' } : undefined));
    await expect(bad.sites.create(access, input)).rejects.toMatchObject({
      code: 'tool_unreachable',
    });
    expect(bad.calls.at(-1)!.at).toBe('DELETE /projects/p1');
  });

  it('says the state, and the last lines of a failed build', async () => {
    const of = (status: string) =>
      server(() => ({
        status,
        commit: 'abc',
        logs: JSON.stringify([{ output: 'step' }, { output: ' npm ERR ' }, { output: '' }]),
      })).sites.state(access, 'p1/a1', 'd1');
    expect(await of('in_progress')).toMatchObject({ state: 'building', reason: null });
    expect(await of('finished')).toMatchObject({ state: 'ready', commit: 'abc' });
    expect(await of('failed')).toMatchObject({ state: 'failed', reason: 'step\nnpm ERR' });
    expect((await of('cancelled-by-user')).state).toBe('failed');
  });

  it('puts the names of the person before its own, and says one already used (029: C2, C3)', async () => {
    const { sites, calls } = server(() => ({}));
    const names = ['www.cafe.example', 'cafe.example'];
    expect(
      await sites.domains.records(access, 'p1/a1', {
        names,
        addresses: ['192.0.2.1', '192.0.2.2'],
      }),
    ).toEqual(names.map((name) => ({ type: 'A', name, value: '192.0.2.1' })));
    await sites.domains.set(access, 'p1/a1', { names, address: 'https://a.example' });
    await sites.domains.clear(access, 'p1/a1', { address: 'https://a.example' });
    expect(calls).toMatchObject([
      {
        at: 'PATCH /applications/a1',
        body: {
          domains: 'https://www.cafe.example,https://cafe.example,https://a.example',
          redirect: 'both',
        },
      },
      { body: { domains: 'https://a.example', redirect: 'both' } },
    ]);
    await sites.domains.set(access, 'p1/a1', {
      names: ['cafe.example', 'www.cafe.example'],
      address: 'https://a.example',
    });
    expect(calls.at(-1)!.body).toMatchObject({ redirect: 'non-www' });
    const used = coolifyTool({
      fetch: async () => new Response('{"message":"Domain conflicts detected."}', { status: 409 }),
    });
    await expect(
      used.sites.domains.set(access, 'p1/a1', { names, address: 'https://a.example' }),
    ).rejects.toMatchObject({ code: 'domain_taken' });
  });

  it('removes the application, its project and its key; already gone is done (C11)', async () => {
    let tries = 0;
    const { sites, calls } = server((at) => {
      if (at === 'DELETE /projects/p1') return (tries += 1) < 2 ? undefined : {};
      return {};
    });
    await sites.remove(access, { id: 'p1/a1', keyId: 'k1' });
    expect(calls.map((c) => c.at.split('?')[0])).toEqual([
      'DELETE /applications/a1',
      'DELETE /projects/p1',
      'DELETE /security/keys/k1',
    ]);
    await server(() => undefined).sites.remove(access, { id: 'p1/a1', keyId: 'k1' });
  });
});
