import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { netlifyTool } from './index.ts';

const tool = (answers: Record<string, [number, unknown]>) =>
  netlifyTool({
    fetch: async (url) => {
      const [status, body] = answers[new URL(url).pathname.replace('/api/v1', '')]!;
      return new Response(JSON.stringify(body), { status });
    },
  });
const access = { key: 'k', address: null };

describe('the hosting account (038d)', () => {
  it('gives whose key it is and its teams', async () => {
    const probe = await tool({
      '/user': [200, { full_name: 'Ana', email: 'a@example.test' }],
      '/accounts': [200, [{ slug: 'ana', name: 'Ana’s team', id: '1' }]],
    }).probe(access);
    expect(probe).toEqual({ identity: 'Ana', places: [{ id: 'ana', name: 'Ana’s team' }] });
  });

  it('says a refused key and a service that fails', async () => {
    const refused: [number, unknown] = [401, {}];
    await expect(
      tool({ '/user': refused, '/accounts': refused }).probe(access),
    ).rejects.toMatchObject({ code: 'tool_key_refused' });
    await expect(
      tool({ '/user': [500, {}], '/accounts': [500, {}] }).probe(access),
    ).rejects.toMatchObject({ code: 'tool_unreachable' });
  });
});

describe('sites at the host (025)', () => {
  const access = { key: 'k', address: null };
  function host(answers: Record<string, unknown>) {
    const calls: { at: string; body: unknown }[] = [];
    const tool = netlifyTool({
      fetch: async (url, init) => {
        const at = `${init?.method} ${url.replace('https://api.netlify.com/api/v1', '')}`;
        calls.push({ at, body: init?.body ? JSON.parse(String(init.body)) : undefined });
        if (!(at in answers)) return new Response('', { status: 404 });
        const answer = answers[at];
        return answer === null ? new Response(null, { status: 204 }) : Response.json(answer);
      },
    });
    return { sites: tool.sites, calls };
  }
  const repository = { provider: 'code', path: 'a/b', branch: 'staging', ssh: '' };

  it('links the repository first, then asks for builds', async () => {
    const answers: Record<string, unknown> = {
      'GET /sites/s1': { build_settings: {} },
      'PATCH /sites/s1': {},
      'GET /sites/s1/deploys?per_page=1': [{ id: 'd1' }],
      'POST /sites/s1/builds': { deploy_id: 'd2' },
    };
    const { sites, calls } = host(answers);
    expect(await sites.deploy(access, 's1', { keyId: 'k1', repository })).toBe('d1');
    expect(calls[1]!.body).toMatchObject({
      repo: { repo_path: 'a/b', repo_branch: 'staging', deploy_key_id: 'k1' },
    });
    answers['GET /sites/s1'] = { build_settings: { repo_branch: 'staging' } };
    expect(await sites.deploy(access, 's1', { keyId: 'k1', repository })).toBe('d2');
  });

  it('writes, replaces and removes variables of this site only', async () => {
    const { sites, calls } = host({
      'GET /sites/s1': { account_slug: 'team' },
      'GET /accounts/team/env?site_id=s1': [{ key: 'OLD' }, { key: 'KEPT' }],
      'POST /accounts/team/env?site_id=s1': [],
      'PUT /accounts/team/env/KEPT?site_id=s1': {},
      'DELETE /accounts/team/env/OLD?site_id=s1': null,
    });
    await sites.variables(access, 's1', { KEPT: '1', NEW: '2' }, ['OLD', 'NEVER']);
    expect(calls.slice(2).map((c) => c.at.split(' ')[0])).toEqual(['POST', 'PUT', 'DELETE']);
    expect(calls.every((c) => c.at === 'GET /sites/s1' || c.at.endsWith('site_id=s1'))).toBe(true);
  });

  it('says the state of a deployment, and what the host said', async () => {
    const at = 'GET /sites/s1/deploys/d1';
    const of = (state: string) =>
      host({ [at]: { state, commit_ref: 'abc', error_message: 'why' } }).sites.state(
        access,
        's1',
        'd1',
      );
    expect(await of('ready')).toMatchObject({ state: 'ready', commit: 'abc' });
    expect(await of('error')).toMatchObject({ state: 'failed', reason: 'why' });
    for (const s of ['new', 'building', 'uploading', 'processing'])
      expect((await of(s)).state, s).toBe('building');
  });

  it('knows a genuine notice by its signature and its body (C8)', () => {
    const { notices } = host({}).sites;
    const sign = (body: string, secret: string) => {
      const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const text = `${part({ alg: 'HS256' })}.${part({ iss: 'host', sha256: createHash('sha256').update(body).digest('hex') })}`;
      return new Headers({
        'x-webhook-signature': `${text}.${createHmac('sha256', secret).update(text).digest('base64url')}`,
      });
    };
    expect(notices.genuine('{}', sign('{}', 's'), 's')).toBe(true);
    expect(notices.genuine('{"a":1}', sign('{}', 's'), 's')).toBe(false);
    expect(notices.genuine('{}', sign('{}', 'other'), 's')).toBe(false);
    expect(notices.genuine('{}', new Headers(), 's')).toBe(false);
  });

  it('says what to write for a domain, and never writes twice what is right (029: C3, C5)', async () => {
    const names = ['cafe.example', 'www.cafe.example'];
    const answers: Record<string, unknown> = {
      'GET /sites/s1': { name: 'shop', custom_domain: null },
      'PATCH /sites/s1': {},
      'GET /sites/s1/ssl': {},
      'POST /sites/s1/ssl': {},
    };
    const { sites, calls } = host(answers);
    const { domains } = sites;
    expect(await domains.records(access, 's1', { names, zone: 'cafe.example' })).toEqual([
      { type: 'A', name: 'cafe.example', value: '75.2.60.5' },
      { type: 'CNAME', name: 'www.cafe.example', value: 'shop.netlify.app' },
    ]);
    await domains.set(access, 's1', { names });
    expect(calls.at(-1)).toEqual({
      at: 'PATCH /sites/s1',
      body: { custom_domain: 'cafe.example', domain_aliases: ['www.cafe.example'] },
    });
    // Asked for, not there yet.
    expect(await domains.secure(access, 's1', names)).toBe(false);
    answers['GET /sites/s1'] = {
      name: 'shop',
      custom_domain: 'cafe.example',
      domain_aliases: ['www.cafe.example'],
    };
    answers['GET /sites/s1/ssl'] = { domains: names };
    calls.length = 0;
    await domains.set(access, 's1', { names });
    expect(await domains.secure(access, 's1', names)).toBe(true);
    expect(calls.map((c) => c.at.split(' ')[0])).toEqual(['GET', 'GET']);
  });

  it('tells a domain used elsewhere from a host that asks to wait (029: C2)', async () => {
    const said = (message: string) =>
      netlifyTool({
        fetch: async (_url, init) =>
          init?.method === 'PATCH'
            ? Response.json({ errors: { custom_domain: [message] } }, { status: 422 })
            : Response.json({ custom_domain: null }),
      }).sites.domains.set(access, 's1', { names: ['cafe.example'] });
    await expect(said('must be unique (cafe.example)')).rejects.toMatchObject({
      code: 'domain_taken',
    });
    await expect(said('can only be changed 3 times per hour on this plan')).rejects.toMatchObject({
      code: 'domain_later',
    });
  });

  it('counts a site already gone as removed (C11)', async () => {
    await host({}).sites.remove(access, { id: 's1', keyId: 'k1' });
  });
});
