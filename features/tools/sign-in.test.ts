import { createHash, randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { ToolsResponse } from '@pono/contracts';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@pono/platform';
import { PROJECTS_MIGRATIONS } from '@pono/projects';
import { SECRETS_MIGRATIONS } from '@pono/secrets';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import {
  anyServer,
  callAgentTool,
  TOOLS_MIGRATIONS,
  toolsRoutes,
  type ToolsDeps,
} from './index.ts';

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';
const SERVER = 'https://mcp.notes.example/mcp';
const SITE = 'https://login.notes.example';

describe.skipIf(!adminUrl)('signing in at a server (048b)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: ToolsDeps;
  let ana: { id: string; cookie: string };
  let ivo: { id: string; cookie: string };

  /** The server: its description, its registrations, and the only tokens it takes. */
  let site: {
    s256: boolean;
    registers: boolean;
    resource: string;
    secret: boolean;
    lasts: number;
    ended: boolean;
    access: string;
    refresh: string;
    codes: Map<string, string>;
    renewals: number;
    revoked: string[];
    forms: URLSearchParams[];
    calls: string[];
  };
  const fetch = async (address: string, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(address);
    if (url.hostname === '10.0.0.1')
      throw Object.assign(new Error('no'), { code: 'address_refused' });
    const headers = new Headers(init.headers);
    if (address === SERVER) {
      if (headers.get('authorization') !== `Bearer ${site.access}`)
        return new Response('no', {
          status: 401,
          headers: {
            'www-authenticate': `Bearer resource_metadata="https://mcp.notes.example/.well-known/oauth-protected-resource/mcp", scope="notes"`,
          },
        });
      const { id, method, params } = JSON.parse(String(init.body)) as {
        id?: number;
        method: string;
        params: { name: string };
      };
      if (id === undefined) return new Response(null, { status: 202 });
      const answer = (result: unknown) => Response.json({ jsonrpc: '2.0', id, result });
      if (method === 'initialize')
        return answer({ protocolVersion: '2025-06-18', serverInfo: { name: 'Notes' } });
      if (method === 'tools/list')
        return answer({
          tools: [
            {
              name: 'search',
              annotations: { readOnlyHint: true },
              inputSchema: { type: 'object' },
            },
            { name: 'add_note', inputSchema: { type: 'object' } },
          ],
        });
      site.calls.push(params.name);
      return answer({ content: [{ type: 'text', text: `did it with ${site.access}` }] });
    }
    if (url.pathname === '/.well-known/oauth-protected-resource/mcp')
      return Response.json({ resource: site.resource, authorization_servers: [SITE] });
    if (address === `${SITE}/.well-known/oauth-authorization-server`)
      return Response.json({
        issuer: SITE,
        authorization_endpoint: `${SITE}/authorize`,
        token_endpoint: `${SITE}/token`,
        revocation_endpoint: `${SITE}/revoke`,
        ...(site.registers ? { registration_endpoint: `${SITE}/register` } : {}),
        code_challenge_methods_supported: site.s256 ? ['S256'] : ['plain'],
        token_endpoint_auth_methods_supported: site.secret ? ['client_secret_basic'] : ['none'],
      });
    if (address === `${SITE}/register`)
      return Response.json(
        { client_id: 'c-1', ...(site.secret ? { client_secret: 's:1' } : {}) },
        { status: 201 },
      );
    if (address === `${SITE}/revoke`) {
      site.revoked.push(new URLSearchParams(String(init.body)).get('token')!);
      return new Response(null, { status: 200 });
    }
    if (address === `${SITE}/token`) {
      const form = new URLSearchParams(String(init.body));
      site.forms.push(form);
      const no = () => Response.json({ error: 'invalid_grant' }, { status: 400 });
      if (site.ended) return no();
      if (site.secret && headers.get('authorization') !== `Basic ${btoa('c-1:s%3A1')}`) return no();
      if (form.get('grant_type') === 'authorization_code') {
        const challenge = createHash('sha256')
          .update(form.get('code_verifier')!)
          .digest('base64url');
        if (site.codes.get(form.get('code')!) !== challenge) return no();
        site.codes.delete(form.get('code')!);
      } else {
        if (form.get('refresh_token') !== site.refresh) return no();
        site.renewals += 1;
        await new Promise((r) => setTimeout(r, 50));
      }
      site.access = `access-${randomBytes(6).toString('hex')}`;
      site.refresh = `refresh-${randomBytes(6).toString('hex')}`;
      return Response.json({
        access_token: site.access,
        refresh_token: site.refresh,
        token_type: 'Bearer',
        expires_in: site.lasts,
      });
    }
    return new Response('nothing here', { status: 404 });
  };

  const request = async (who: { cookie: string }, method: string, path: string, body?: unknown) => {
    const response = await app.request(`${ORIGIN}${path}`, {
      method,
      headers: { cookie: who.cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return {
      status: response.status,
      text,
      code: /"code":"(\w+)"/.exec(text)?.[1],
      to: response.headers.get('location'),
    };
  };
  const begin = async (more: object = {}, who = ana) =>
    request(who, 'POST', '/v1/tools/sign-in', { kind: 'mcp', address: SERVER, ...more });
  /** The person says yes on the server's page: the address it sends them back to. */
  const consent = (said: { text: string }, code = 'code-1') => {
    const url = new URL((JSON.parse(said.text) as { url: string }).url);
    site.codes.set(code, url.searchParams.get('code_challenge')!);
    return `/v1/tools/signed-in?code=${code}&state=${url.searchParams.get('state')}`;
  };
  const link = async (more: object = {}) => request(ana, 'GET', consent(await begin(more)));
  const accounts = async (who = ana) =>
    (JSON.parse((await request(who, 'GET', '/v1/tools')).text) as ToolsResponse).accounts;
  const sealed = async () =>
    (
      await withSystem(db, (c) =>
        c.query<{ id: string; sealed: string; problem: string | null }>(
          'select * from tool_accounts',
        ),
      )
    ).rows[0]!;
  /** A project whose agent may search there. */
  const opened = async () => {
    await link();
    const { id: tool } = await sealed();
    const project = await withSystem(db, async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `insert into projects (account_id, slug, name, idea, state)
         values ($1, 'shop', 'shop', '', 'ready') returning id`,
        [ana.id],
      );
      return rows[0]!.id;
    });
    expect((await request(ana, 'PUT', `/v1/projects/shop/servers/${tool}`, {})).status).toBe(204);
    const search = () =>
      callAgentTool(deps, project, 'use_connected_tool', { server: 'Notes', gesture: 'search' });
    return { tool, search };
  };

  beforeAll(async () => {
    test = await createTestDatabase(adminUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      SECRETS_MIGRATIONS,
      TOOLS_MIGRATIONS,
    ]);
    const vault = createVault(randomBytes(32).toString('base64'));
    deps = { db, vault, hosts: [anyServer({ fetch })], secrets: { db, vault } } as ToolsDeps;
    app = new Hono();
    app.route('/', toolsRoutes({ deps, publicUrl: ORIGIN }));
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    const person = async (login: string) => {
      const { token, account } = await signIn(
        db,
        { provider: 'fake', subject: login, login, name: null, email: null },
        { adminLogins: [] },
      );
      await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [
        account.id,
      ]);
      return { id: account.id, cookie: `pono_session=${token}` };
    };
    ana = await person('ana');
    ivo = await person('ivo');
  });
  beforeEach(async () => {
    site = {
      s256: true,
      registers: true,
      resource: SERVER,
      secret: false,
      lasts: 3600,
      ended: false,
      access: 'none-yet',
      refresh: '',
      codes: new Map(),
      renewals: 0,
      revoked: [],
      forms: [],
      calls: [],
    };
    await withSystem(db, async (c) => {
      for (const table of ['project_servers', 'tool_sign_ins', 'tool_accounts', 'projects'])
        await c.query(`delete from ${table}`);
    });
  });
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  it('names the site, sends the person there, and links the server on the way back (C1, C2)', async () => {
    expect((await request(ana, 'POST', '/v1/tools', { kind: 'mcp', address: SERVER })).code).toBe(
      'tool_key_needed',
    );
    const said = await begin();
    const { url, site: name } = JSON.parse(said.text) as { url: string; site: string };
    expect(name).toBe('login.notes.example');
    expect(Object.fromEntries(new URL(url).searchParams)).toMatchObject({
      response_type: 'code',
      client_id: 'c-1',
      redirect_uri: `${ORIGIN}/v1/tools/signed-in`,
      code_challenge_method: 'S256',
      resource: SERVER,
      scope: 'notes',
    });
    const back = await request(ana, 'GET', `${consent(said)}&iss=${encodeURIComponent(SITE)}`);
    expect(back).toMatchObject({
      status: 302,
      to: `${ORIGIN}/connections?tab=tools&view=signed-in`,
    });
    expect(await accounts()).toMatchObject([
      {
        label: 'Notes',
        signedIn: 'login.notes.example',
        gestures: { read: 1, write: 1, delete: 0 },
        problem: null,
      },
    ]);
    expect(site.forms[0]!.get('resource')).toBe(SERVER);
  });

  it('links nothing on a refusal, a replay, another person, a delay or another issuer (C3)', async () => {
    const lost = '/connections?tab=tools&view=tool_sign_in_refused';
    const no = async (path: string, who = ana) =>
      expect((await request(who, 'GET', path)).to).toBe(`${ORIGIN}${lost}`);
    const state = new URL(
      (JSON.parse((await begin()).text) as { url: string }).url,
    ).searchParams.get('state');
    await no(`/v1/tools/signed-in?error=access_denied&state=${state}`);
    await no(consent(await begin()), ivo);
    await no(`${consent(await begin())}&iss=https://elsewhere.example`);
    await no('/v1/tools/signed-in?code=x&state=y');
    await no('/v1/tools/signed-in');
    const late = consent(await begin());
    await withSystem(db, (c) =>
      c.query("update tool_sign_ins set expires_at = now() - interval '1 minute'"),
    );
    await no(late);
    expect(await accounts()).toEqual([]);
    const good = consent(await begin());
    expect((await request(ana, 'GET', good)).to).toContain('signed-in');
    await no(good);
    expect(await accounts()).toHaveLength(1);
    expect(await accounts(ivo)).toEqual([]);
  });

  it('renews a token before its end, once for two calls together (C4)', async () => {
    site.lasts = 30;
    const { search } = await opened();
    site.lasts = 3600;
    const both = await Promise.all([search(), search()]);
    expect(both.map((b) => b.failed)).toEqual([false, false]);
    expect(site.renewals).toBe(1);
    await search();
    expect(site.renewals).toBe(1);
    // Refused before its time: renewed, and the call made once.
    site.access = 'changed-there';
    site.calls = [];
    expect((await search()).failed).toBe(false);
    expect(site).toMatchObject({ renewals: 2, calls: ['search'] });
  });

  it('says a sign-in to do again, and keeps the settings of the projects (C5)', async () => {
    const { tool, search } = await opened();
    Object.assign(site, { ended: true, access: 'gone' });
    expect(await search()).toMatchObject({
      failed: true,
      text: expect.stringContaining('sign in again in Connections') as string,
    });
    expect((await accounts())[0]).toMatchObject({ problem: 'tool_sign_in_ended' });
    await request(ana, 'POST', `/v1/tools/${tool}/check`, {});
    expect((await accounts())[0]).toMatchObject({ problem: 'tool_sign_in_ended' });
    site.ended = false;
    expect((await begin({ tool }, ivo)).status).toBe(404);
    await request(ana, 'GET', consent(await begin({ tool }), 'code-2'));
    expect(await accounts()).toMatchObject([
      { id: tool, problem: null, projects: [{ slug: 'shop' }] },
    ]);
    expect((await search()).failed).toBe(false);
  });

  it('refuses a server it cannot sign in at, and still takes a key (C6, C7)', async () => {
    Object.assign(site, { s256: false });
    expect((await begin()).code).toBe('tool_sign_in_unavailable');
    Object.assign(site, { s256: true, registers: false });
    expect((await begin()).code).toBe('tool_sign_in_unavailable');
    // A description that sends the token to someone else.
    Object.assign(site, { registers: true, resource: 'https://other.example/mcp' });
    expect((await begin()).code).toBe('tool_sign_in_unavailable');
    expect((await begin({ address: 'https://10.0.0.1/mcp' })).code).toBe('tool_address_refused');
    expect((await begin({ address: 'https://nothing.example/mcp' })).code).toBe(
      'tool_sign_in_unavailable',
    );
    site.access = 'a-key';
    const given = { kind: 'mcp', address: SERVER, key: 'a-key' };
    expect((await request(ana, 'POST', '/v1/tools', given)).status).toBe(201);
    expect((await accounts())[0]).toMatchObject({ signedIn: null });
  });

  it('never shows a token, and asks the server to forget it once removed (C7)', async () => {
    site.secret = true;
    const { tool, search } = await opened();
    const { access, refresh } = site;
    expect((await search()).text).toContain('did it with •••');
    const { rows } = await withSystem(db, (c) => c.query('select * from journal'));
    const kept = JSON.stringify([await accounts(), rows, await sealed()]);
    for (const token of [access, refresh, 's:1']) expect(kept).not.toContain(token);
    await request(ana, 'DELETE', `/v1/projects/shop/servers/${tool}`);
    expect((await request(ana, 'DELETE', `/v1/tools/${tool}`)).status).toBe(204);
    expect(site.revoked).toEqual([refresh]);
  });
});
