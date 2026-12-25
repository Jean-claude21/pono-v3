import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { ProjectToolsResponse, StackResponse, ToolsResponse } from '@pono/contracts';
import {
  createDatabase,
  createVault,
  PLATFORM_MIGRATIONS,
  privateAddress,
  publicFetch,
  runMigrations,
  toErrorBody,
  withSystem,
  type Database,
} from '@pono/platform';
import {
  createProject,
  deleteProject,
  PROJECTS_MIGRATIONS,
  type ProjectsDeps,
} from '@pono/projects';
import { releaseSecrets, secretValues, SECRETS_MIGRATIONS } from '@pono/secrets';
import { createTestDatabase, type TestDatabase } from '@pono/testing';
import { freeLabel, placeFor, senderPlace } from './domain.ts';
import {
  agentTools,
  callAgentTool,
  chooseDatabase,
  stackDatabase,
  takeStack,
  checkAddress,
  databaseAccess,
  forgetProjectTools,
  offeredMeasures,
  projectAudience,
  projectTracker,
  setBells,
  TOOLS_MIGRATIONS,
  toolsRoutes,
  type AgentTool,
  type ToolHost,
  type ToolsDeps,
} from './index.ts';

describe('addresses, places and names (038d)', () => {
  it('takes an https address only, without sign-in or query (C4)', () => {
    expect(checkAddress('host.example.com/')).toBe('https://host.example.com');
    expect(checkAddress(' https://a.example/tools/ ')).toBe('https://a.example/tools');
    for (const bad of ['http://a.example', 'https://u:p@a.example', 'localhost', 'ftp://a.b', ''])
      expect(checkAddress(bad), bad).toBeNull();
  });

  it('never reaches a private address, by number or by name (C4)', async () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '169.254.169.254',
      '::1',
      '::ffff:7f00:1',
      'fd00::1',
    ])
      expect(privateAddress(ip), ip).toBe(true);
    expect(privateAddress('93.184.216.34')).toBe(false);
    for (const address of [
      'http://example.com/',
      'https://127.0.0.1/',
      'https://2130706433/',
      'https://[::1]/',
      // A name that leads to this machine.
      'https://localhost/',
    ])
      await expect(publicFetch(address), address).rejects.toMatchObject({
        code: 'address_refused',
      });
  });

  it('takes the only place, asks among several, and reads the domain of a sender', () => {
    const one = [{ id: 'a', name: 'mail.example' }];
    const two = [...one, { id: 'b', name: 'b.example' }];
    expect(placeFor(one, null)?.id).toBe('a');
    expect(placeFor(two, null)).toBeUndefined();
    expect(placeFor(two, 'c')).toBeUndefined();
    expect(senderPlace(two, 'hello@B.example')?.id).toBe('b');
    for (const bad of [
      'hello@other.example',
      'x@sub.b.example',
      'b.example',
      'a@b.example\nBcc: x',
    ])
      expect(senderPlace(two, bad), bad).toBeUndefined();
    expect(freeLabel('Host', ['host', 'Host 2'])).toBe('Host 3');
  });
});

const serverUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';

describe.skipIf(!serverUrl)('the accounts of a person at outside tools (038d)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: ToolsDeps;
  let projects: ProjectsDeps;
  let ana: { id: string; login: string };
  let ivo: { id: string; login: string };
  let anaCookie: string;
  let ivoCookie: string;
  const mailKeys = new Map<string, string>();
  const opened: string[] = [];
  /** The addresses the payment tool calls, by version and key. */
  const bells = new Map<string, string>();
  let bellRefused = false;
  let places = [{ id: 'team', name: 'Team' }];
  let created: string[] = [];

  const host = (
    id: string,
    categories: ToolHost['categories'][number] | ToolHost['categories'],
    more: Partial<ToolHost> = {},
  ): ToolHost => ({
    id,
    name: id,
    categories: typeof categories === 'string' ? [categories] : categories,
    selfHosted: false,
    keyPage: `https://${id}.example/keys`,
    probe: async ({ key }) => {
      if (key.startsWith('bad')) throw Object.assign(new Error(key), { code: 'tool_key_refused' });
      if (key.startsWith('weak')) throw Object.assign(new Error(key), { code: 'tool_key_limited' });
      if (key.startsWith('down')) throw new Error(`boom ${key}`);
      return { identity: `owner of ${key.slice(0, 3)}`, places };
    },
    ...more,
  });

  async function person(login: string) {
    const { token, account } = await signIn(
      db,
      { provider: 'fake', subject: login, login, name: null, email: null },
      { adminLogins: [] },
    );
    await db.query("update accounts set terms_version = '2026-12-17' where id = $1", [account.id]);
    return { who: { id: account.id, login }, cookie: `pono_session=${token}` };
  }

  const ask = async (cookie: string, method: string, path: string, body?: unknown) => {
    const response = await app.request(`${ORIGIN}${path}`, {
      method,
      headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, text, code: /"code":"(\w+)"/.exec(text)?.[1] };
  };
  const connect = async (kind: string, key = 'key-value-1', more: object = {}) =>
    (
      JSON.parse((await ask(anaCookie, 'POST', '/v1/tools', { kind, key, ...more })).text) as {
        id: string;
      }
    ).id;
  const list = async (cookie = anaCookie) =>
    JSON.parse((await ask(cookie, 'GET', '/v1/tools')).text) as ToolsResponse;

  beforeAll(async () => {
    test = await createTestDatabase(serverUrl!);
    db = createDatabase(test.url);
    await runMigrations(db, [
      PLATFORM_MIGRATIONS,
      ACCOUNTS_MIGRATIONS,
      PROJECTS_MIGRATIONS,
      SECRETS_MIGRATIONS,
      TOOLS_MIGRATIONS,
    ]);
    const vault = createVault(randomBytes(32).toString('base64'));
    deps = {
      db,
      vault,
      secrets: { db, vault },
      hosts: [
        host('alpha', 'hosting'),
        host('beta', 'hosting', { selfHosted: true, keyPage: '/keys' }),
        host('base', 'database'),
        host('post', 'email', {
          opens: {
            email: {
              open: async (_access, { name, sender }) => {
                const id = `k${mailKeys.size + 1}`;
                mailKeys.set(id, name);
                return {
                  issuedId: id,
                  values: {
                    key: { value: `send-only-${id}`, host: 'api.post.example' },
                    // A tool that forgets one of its values (C4).
                    ...(sender === 'half@mail.example' ? {} : { sender: { value: sender ?? '' } }),
                  },
                };
              },
              close: async (_access, id) => void mailKeys.delete(id),
            },
          },
        }),
        host('both', ['errors', 'audience'], {
          agent: {
            address: 'https://both.example/mcp',
            tools: [
              {
                name: 'both_guide',
                description: 'Its guide.',
                reads: 'docs',
                inputSchema: { type: 'object', properties: {} },
                remote: () => ({ name: 'guide', arguments: {} }),
              },
            ],
          },
          opens: {
            errors: {
              open: async () => ({
                values: { dsn: { value: 'https://dsn@both.example/1' } },
                page: 'https://both.example/errors',
              }),
            },
            audience: { open: async () => ({ values: { to: { value: 'both https://b 1' } } }) },
          },
        }),
        host('pay', 'payment', {
          testKey: true,
          probe: async ({ key }) => {
            const [live, test] = key.split('\n');
            if (live?.startsWith('test-') || test?.startsWith('live-'))
              throw Object.assign(new Error('no'), { code: 'tool_key_mode' });
            return {
              identity: '',
              places: [{ id: 'account', name: '' }],
              modes: [...(test ? ['test' as const] : []), ...(live ? ['live' as const] : [])],
            };
          },
          opens: {
            payment: {
              holdsKey: true,
              open: async ({ key }) => {
                const [live, test] = key.split('\n');
                const by = (a?: string, b?: string) => ({
                  ...(a ? { development: a } : {}),
                  ...(b ? { production: b } : {}),
                });
                return {
                  values: {
                    provider: { value: by(test && 'pay', live && 'pay') },
                    key: { value: by(test, live), host: 'api.pay.example' },
                  },
                };
              },
              bell: {
                set: async ({ key }, { scope, url }) => {
                  if (bellRefused)
                    throw Object.assign(new Error('no'), { code: 'tool_key_limited' });
                  bells.set(`${scope} ${key.split('\n')[scope === 'production' ? 0 : 1]}`, url);
                  return `b-${scope}`;
                },
                remove: async ({ key }, { scope }) =>
                  void bells.delete(`${scope} ${key.split('\n')[scope === 'production' ? 0 : 1]}`),
              },
            },
          },
        }),
        host('watch', 'errors', {
          opens: {
            errors: {
              open: async (_access, { name, place }) => {
                if (place === 'closed')
                  throw Object.assign(new Error('no'), { code: 'tool_key_limited' });
                opened.push(`${place}/${name}`);
                return {
                  values: { dsn: { value: 'https://sending-pass@watch.example/7' } },
                  page: 'https://watch.example/7',
                };
              },
            },
          },
        }),
        host('stats', 'audience', {
          signIn: true,
          opens: {
            audience: {
              open: async ({ key }, { name, place, domain }) => {
                opened.push(`${key.replace('\n', ':')} ${place} ${name} ${domain}`);
                return {
                  place: { id: 'site/1', name },
                  page: 'https://stats.example/1',
                  values: { to: { value: 'stats https://stats.example 1' } },
                };
              },
            },
          },
          audience: {
            measures: [{ key: 'v', name: { fr: 'v', en: 'v' }, unit: 'count', better: 'up' }],
            read: async (_access, { name, place }) => {
              opened.push(`read ${place} ${name}`);
              return { now: { v: 1 }, before: { v: null }, tops: [] };
            },
          },
        }),
      ],
    };
    projects = {
      db,
      vault,
      repositoryToken: async () => 'token',
      repositories: {} as ProjectsDeps['repositories'],
      databases: {
        create: async (name, projectId) => {
          const own = await databaseAccess(deps, { projectId });
          created.push(`${own ? `${own.key}@${own.place}` : 'pono'}`);
          return { id: `db-${name}`, connectionUri: 'postgres://x', region: 'r' };
        },
        delete: async (id) => {
          const own = await databaseAccess(deps, { databaseId: id });
          created.push(`deleted with ${own ? own.key : 'pono'}`);
        },
      },
      ownDatabase: (who, project, choice) => chooseDatabase(deps, who, project, choice),
      stackDatabase: (who) => stackDatabase(deps, who),
      onReady: (who, ready) => takeStack(deps, who, ready.slug),
      beforeDelete: (input) => forgetProjectTools(deps, input),
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', toolsRoutes({ deps, publicUrl: ORIGIN }));
    ({ who: ana, cookie: anaCookie } = await person('ana'));
    ({ who: ivo, cookie: ivoCookie } = await person('ivo'));
  }, 60_000);

  beforeEach(async () => {
    places = [{ id: 'team', name: 'Team' }];
    created = [];
    mailKeys.clear();
    opened.length = 0;
    await withSystem(db, async (c) => {
      await c.query('delete from projects');
      await c.query('delete from stack_tools');
      await c.query('delete from tool_accounts');
    });
  });

  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });

  async function project(slug: string) {
    await withSystem(db, (c) =>
      c.query(
        `insert into projects (account_id, slug, name, idea, state) values ($1, $2, $2, '', 'ready')`,
        [ana.id, slug],
      ),
    );
  }

  it('tries a key before keeping it, and says which way it failed (C1, C3)', async () => {
    for (const [key, code] of [
      ['bad-key', 'tool_key_refused'],
      ['weak-key', 'tool_key_limited'],
      ['down-key', 'tool_unreachable'],
    ] as const) {
      const answer = await ask(anaCookie, 'POST', '/v1/tools', { kind: 'alpha', key });
      expect(answer.code).toBe(code);
      expect(answer.text).not.toContain(key);
    }
    expect(
      (await ask(anaCookie, 'POST', '/v1/tools', { kind: 'beta', key: 'k', address: 'http://a.b' }))
        .code,
    ).toBe('tool_address_refused');
    expect((await list()).accounts).toEqual([]);

    await connect('alpha', 'secret-key-one');
    const { accounts } = await list();
    expect(accounts[0]).toMatchObject({ label: 'alpha', identity: 'owner of sec', problem: null });
    const kept = await withSystem(db, async (c) => ({
      rows: (await c.query('select * from tool_accounts')).rows,
      journal: (await c.query('select * from journal')).rows,
    }));
    expect(JSON.stringify([accounts, kept])).not.toContain('secret-key-one');
  });

  it('keeps several accounts of the same tool, visible to their person only (C2, C5)', async () => {
    const first = await connect('alpha');
    await connect('alpha', 'other-key');
    await connect('alpha', 'third-key', { label: 'Client' });
    expect((await list()).accounts.map((a) => a.label)).toEqual(['alpha', 'alpha 2', 'Client']);
    expect((await list(ivoCookie)).accounts).toEqual([]);
    for (const [method, path, body] of [
      ['POST', `/v1/tools/${first}/check`, {}],
      ['PUT', `/v1/tools/${first}/key`, { key: 'mine' }],
      ['DELETE', `/v1/tools/${first}`, undefined],
    ] as const)
      expect((await ask(ivoCookie, method, path, body)).status, path).toBe(404);
    expect((await app.request(`${ORIGIN}/v1/tools`)).status).toBe(401);
    expect(ivo.id).not.toBe(ana.id);
  });

  describe('the stack (046)', () => {
    const put = (category: string, body: object, cookie = anaCookie) =>
      ask(cookie, 'PUT', `/v1/stack/${category}`, body);
    const stack = async (cookie = anaCookie) =>
      (JSON.parse((await ask(cookie, 'GET', '/v1/stack')).text) as StackResponse).stack;
    const needs = async () => Object.fromEntries((await stack()).map((s) => [s.category, s.needs]));

    it('keeps a tool per need, linked or not, and says what is missing (C1, C2, C3, C9)', async () => {
      expect(await stack()).toEqual([]);
      await put('hosting', { kind: 'alpha' });
      await put('email', { kind: 'post' });
      expect(await needs()).toEqual({ hosting: 'link', email: 'link' });
      // Linked: ready with nothing said again.
      const first = await connect('alpha');
      expect((await stack())[0]).toMatchObject({
        kind: 'alpha',
        tool: first,
        place: 'team',
        needs: null,
      });
      await connect('alpha', 'other-key', { label: 'Client' });
      expect(await needs()).toMatchObject({ hosting: 'account' });
      await put('hosting', { kind: 'alpha', tool: first });
      expect(await needs()).toMatchObject({ hosting: null });
      // Two places to choose from; one made for each project, never asked.
      places = [
        { id: 'one', name: 'One' },
        { id: 'two', name: 'Two' },
      ];
      const watch = await connect('watch');
      await put('errors', { kind: 'watch', tool: watch });
      expect(await needs()).toMatchObject({ errors: 'place' });
      await put('errors', { kind: 'watch', tool: watch, place: 'two' });
      places.push({ id: 'new', name: '', fresh: true } as (typeof places)[number]);
      await connect('stats');
      await put('audience', { kind: 'stats' });
      expect((await stack()).find((s) => s.category === 'audience')).toMatchObject({
        place: 'new',
        needs: null,
      });
      places = [{ id: 'd', name: 'mail.example' }];
      const post = await connect('post');
      expect(await needs()).toMatchObject({ errors: null, email: 'sender' });
      expect(
        (await put('email', { kind: 'post', tool: post, sender: 'a@other.example' })).code,
      ).toBe('tool_sender_refused');
      await put('email', { kind: 'post', tool: post, sender: 'hi@mail.example' });
      expect(await needs()).toMatchObject({ email: null });
      // Refused, and someone else's.
      expect((await put('email', { kind: 'alpha' })).code).toBe('tool_invalid');
      expect((await put('hosting', { kind: 'nope' })).code).toBe('tool_unknown');
      expect((await put('hosting', { kind: 'alpha', tool: first }, ivoCookie)).code).toBe(
        'tool_invalid',
      );
      expect(await stack(ivoCookie)).toEqual([]);
      // Taken away: the line stays, the tool leaves it.
      expect((await ask(anaCookie, 'DELETE', `/v1/tools/${watch}`)).status).toBe(204);
      expect(await needs()).toMatchObject({ errors: 'link' });
      await ask(anaCookie, 'DELETE', '/v1/stack/errors');
      expect(await needs()).not.toHaveProperty('errors');
    });

    it('gives a new project every tool that is ready, and names the others (C4, C5, C7)', async () => {
      await project('old');
      places = [{ id: 'd', name: 'mail.example' }];
      await connect('post');
      const alpha = await connect('alpha');
      places = [{ id: 'closed', name: 'Closed' }];
      const watch = await connect('watch');
      await put('hosting', { kind: 'alpha' });
      await put('email', { kind: 'post', sender: 'hi@mail.example' });
      await put('errors', { kind: 'watch' });
      await put('payment', { kind: 'pay' });
      await project('shop');
      await takeStack(deps, ana, 'shop');
      const read = async (slug: string) =>
        JSON.parse(
          (await ask(anaCookie, 'GET', `/v1/projects/${slug}/tools`)).text,
        ) as ProjectToolsResponse;
      const shop = await read('shop');
      expect(shop.choices).toMatchObject([
        { category: 'hosting', tool: alpha },
        { category: 'email', sender: 'hi@mail.example' },
      ]);
      expect(shop.missed.sort((a, b) => a.category.localeCompare(b.category))).toEqual([
        { category: 'errors', kind: 'watch', problem: 'tool_key_limited' },
        { category: 'payment', kind: 'pay', problem: 'stack_link' },
      ]);
      expect(await read('old')).toEqual({ choices: [], missed: [] });
      // Taken by hand since: no longer missing.
      await ask(anaCookie, 'POST', `/v1/tools/${watch}/check`, {});
      expect(
        (
          await ask(anaCookie, 'PUT', '/v1/projects/shop/tools/errors', {
            tool: await (async () => (
              (places = [{ id: 'open', name: 'Open' }]),
              connect('watch')
            ))(),
          })
        ).status,
      ).toBe(204);
      expect((await read('shop')).missed.map((x) => x.category)).toEqual(['payment']);
      // The same again changes nothing.
      const before = await read('shop');
      await takeStack(deps, ana, 'shop');
      expect(await read('shop')).toEqual(before);
    });

    it('takes the databases of the stack, or stops before anything exists (C6)', async () => {
      const create = (name: string, more: object = {}) =>
        createProject(projects, ana, { name, starter: 'none', ...more });
      const names = async () =>
        (await db.query<{ slug: string }>('select slug from projects')).rows.map((r) => r.slug);
      await put('database', { kind: 'base' });
      await expect(create('One')).rejects.toMatchObject({ code: 'stack_database_missing' });
      expect(await names()).toEqual([]);
      const base = await connect('base', 'base-key');
      expect(await stackDatabase(deps, ana)).toEqual({ tool: base, place: 'team' });
      await ask(anaCookie, 'DELETE', '/v1/stack/database');
      expect(await stackDatabase(deps, ana)).toBeNull();
    });
  });

  it('lets each project choose its host, and keeps a tool in use (C6, C10)', async () => {
    await project('shop');
    await project('blog');
    const alpha = await connect('alpha');
    const beta = await connect('beta', 'k2', { address: 'host.example' });
    await ask(anaCookie, 'PUT', '/v1/projects/shop/tools/hosting', { tool: alpha });
    await ask(anaCookie, 'PUT', '/v1/projects/blog/tools/hosting', { tool: beta, place: 'team' });
    const chosen = async (slug: string) =>
      (
        JSON.parse(
          (await ask(anaCookie, 'GET', `/v1/projects/${slug}/tools`)).text,
        ) as ProjectToolsResponse
      ).choices;
    expect(await chosen('shop')).toEqual([
      {
        category: 'hosting',
        tool: alpha,
        place: 'team',
        sender: null,
        page: null,
        bells: [],
        agentReads: true,
      },
    ]);
    expect((await chosen('blog'))[0]!.tool).toBe(beta);
    expect((await ask(ivoCookie, 'GET', '/v1/projects/shop/tools')).status).toBe(404);

    expect((await ask(anaCookie, 'DELETE', `/v1/tools/${alpha}`)).code).toBe('tool_in_use');
    expect((await list()).accounts[0]!.projects).toEqual([{ slug: 'shop', name: 'shop' }]);
    // Another account's key would leave the project's place out of reach.
    places = [{ id: 'elsewhere', name: 'Elsewhere' }];
    expect((await ask(anaCookie, 'PUT', `/v1/tools/${alpha}/key`, { key: 'new' })).code).toBe(
      'tool_other_account',
    );
    places = [{ id: 'team', name: 'Team' }];
    expect((await ask(anaCookie, 'PUT', `/v1/tools/${alpha}/key`, { key: 'new' })).status).toBe(
      204,
    );
    await ask(anaCookie, 'DELETE', '/v1/projects/shop/tools/hosting');
    expect((await ask(anaCookie, 'DELETE', `/v1/tools/${alpha}`)).status).toBe(204);
  });

  it('says a key that stopped working, and keeps the account (C1)', async () => {
    const id = await connect('alpha', 'fine');
    const probe = deps.hosts[0]!.probe;
    deps.hosts[0]!.probe = async () => {
      throw Object.assign(new Error('x'), { code: 'tool_key_refused' });
    };
    await ask(anaCookie, 'POST', `/v1/tools/${id}/check`, {});
    deps.hosts[0]!.probe = probe;
    expect((await list()).accounts[0]).toMatchObject({
      problem: 'tool_key_refused',
      identity: 'owner of fin',
    });
    await ask(anaCookie, 'POST', `/v1/tools/${id}/check`, {});
    expect((await list()).accounts[0]!.problem).toBeNull();
  });

  it('gives the application a key that only sends, and removes it (C9)', async () => {
    await project('shop');
    places = [{ id: 'd1', name: 'mail.example' }];
    const post = await connect('post', 'account-key');
    const url = '/v1/projects/shop/tools/email';
    expect((await ask(anaCookie, 'PUT', url, { tool: post, sender: 'a@other.example' })).code).toBe(
      'tool_sender_refused',
    );
    expect(mailKeys.size).toBe(0);
    await ask(anaCookie, 'PUT', url, { tool: post, sender: 'hi@mail.example' });
    const shop = (
      await withSystem(db, (c) =>
        c.query<{ id: string }>("select id from projects where slug = 'shop'"),
      )
    ).rows[0]!;
    const values = () => secretValues(deps.secrets, ana.id, shop.id);
    expect(JSON.stringify(await values())).toContain('send-only-k1');
    expect(JSON.stringify(await values())).not.toContain('account-key');
    // Another sender: a new key, the former removed.
    mailKeys.set('spare', 'spare');
    await ask(anaCookie, 'PUT', url, { tool: post, sender: 'team@mail.example' });
    expect([...mailKeys.keys()]).toEqual(['spare', 'k3']);
    expect((await ask(anaCookie, 'DELETE', url)).status).toBe(204);
    expect([...mailKeys.keys()]).toEqual(['spare']);
    expect(JSON.stringify(await values())).not.toContain('send-only');

    await ask(anaCookie, 'PUT', url, { tool: post, sender: 'hi@mail.example' });
    expect(mailKeys.size).toBe(2);
    await deleteProject(projects, ana, 'shop', { confirm: 'shop' });
    expect([...mailKeys.keys()]).toEqual(['spare']);
  });

  it('sends the errors of the live site to the tracker chosen, and leaves its history (028b)', async () => {
    await project('shop');
    const watch = await connect('watch', 'account-key');
    const url = '/v1/projects/shop/tools/errors';
    const { projectId } = await idOf('shop');
    const values = async () =>
      JSON.stringify(await releaseSecrets(deps.secrets, ana.id, projectId, 'development'));
    const kept = async () =>
      (
        await withSystem(db, (c) =>
          c.query<{ name: string; scope: string }>('select name, scope from app_secrets'),
        )
      ).rows;
    expect(await projectTracker(deps, projectId)).toBeNull();
    expect((await ask(anaCookie, 'PUT', url, { tool: watch })).status).toBe(204);
    expect(opened).toEqual(['team/pono-shop']);
    // The live site only: neither the sandbox nor the test release receives it (C3).
    expect(await kept()).toEqual([{ name: 'ERRORS_DSN', scope: 'production' }]);
    expect(await values()).not.toContain('sending-pass');
    const answer = await ask(anaCookie, 'GET', '/v1/projects/shop/tools');
    expect(answer.text).toContain('https://watch.example/7');
    expect(answer.text).not.toContain('sending-pass');
    expect(await projectTracker(deps, projectId)).toEqual({
      name: 'watch',
      page: 'https://watch.example/7',
    });
    expect((await ask(ivoCookie, 'PUT', url, { tool: watch })).status).toBe(404);
    expect((await ask(anaCookie, 'DELETE', `/v1/tools/${watch}`)).code).toBe('tool_in_use');

    expect((await ask(anaCookie, 'DELETE', url)).status).toBe(204);
    expect(await kept()).toEqual([]);
    expect(await projectTracker(deps, projectId)).toBeNull();
    // Refused by the tool: said, and nothing is kept.
    places = [{ id: 'closed', name: 'Closed' }];
    const closed = await connect('watch', 'other-key');
    expect((await ask(anaCookie, 'PUT', url, { tool: closed })).code).toBe('tool_key_limited');
    expect(await kept()).toEqual([]);
  });

  it('gives the live site alone where its visits go, and reads that site alone (041)', async () => {
    await project('shop');
    places = [
      { id: 'new/own', name: '', fresh: true } as (typeof places)[number],
      { id: 'site/9', name: 'Other' },
    ];
    const stats = await connect('stats', 'pw', { user: 'ana' });
    const { projectId } = await idOf('shop');
    const url = '/v1/projects/shop/tools/audience';
    expect(await projectAudience(deps, projectId)).toBeNull();
    expect((await ask(anaCookie, 'PUT', url, { tool: stats })).code).toBe('tool_place_missing');
    deps.liveHost = async () => 'shop.example';
    opened.length = 0;
    expect((await ask(anaCookie, 'PUT', url, { tool: stats, place: 'new/own' })).status).toBe(204);
    expect(opened).toEqual(['ana:pw new/own pono-shop shop.example']);
    const kept = await withSystem(db, (c) =>
      c.query('select name, scope from app_secrets where project_id = $1', [projectId]),
    );
    expect(kept.rows).toEqual([{ name: 'VISITS_TO', scope: 'production' }]);
    // The site made is one of the account's from now on, and the key can still be replaced.
    const account = (await list()).accounts.find((a) => a.id === stats)!;
    expect(account.places.at(-1)).toEqual({ id: 'site/1', name: 'pono-shop' });
    expect(JSON.stringify(account)).not.toContain('pw');
    places = [...places, { id: 'site/1', name: 'pono-shop' }];
    expect(
      (await ask(anaCookie, 'PUT', `/v1/tools/${stats}/key`, { user: 'ana', key: 'pw2' })).status,
    ).toBe(204);
    const audience = (await projectAudience(deps, projectId))!;
    expect(audience).toMatchObject({ name: 'stats', source: `${stats} site/1` });
    const at = { from: new Date(0), to: new Date(1) };
    await audience.read(at, at);
    expect(opened.at(-1)).toBe('read site/1 pono-shop');
    expect((await ask(anaCookie, 'DELETE', url)).status).toBe(204);
    expect(await projectAudience(deps, projectId)).toBeNull();
    // What the tools Pono knows would measure, each figure once (042).
    const offered = offeredMeasures(deps);
    expect(offered.length).toBeGreaterThan(0);
    expect(new Set(offered.map((o) => o.measure.key)).size).toBe(offered.length);
    expect(offered[0]!.tools).toContain('stats');
    delete deps.liveHost;
  });

  it('links a tool once for its two categories, each served apart (045 C1, C2)', async () => {
    await project('shop');
    const both = await connect('both', 'account-key');
    expect((await list()).accounts).toHaveLength(1);
    expect((await list()).accounts[0]!.categories).toEqual(['errors', 'audience']);
    const at = (category: string) => `/v1/projects/shop/tools/${category}`;
    expect((await ask(anaCookie, 'PUT', at('hosting'), { tool: both })).code).toBe('tool_invalid');
    for (const category of ['errors', 'audience'])
      expect((await ask(anaCookie, 'PUT', at(category), { tool: both })).status).toBe(204);
    const names = async () =>
      (
        await withSystem(db, (c) =>
          c.query<{ name: string }>('select name from app_secrets order by name'),
        )
      ).rows.map((r) => r.name);
    expect(await names()).toEqual(['ERRORS_DSN', 'VISITS_TO']);
    const { rows } = await withSystem(db, (c) =>
      c.query<{ id: string }>('select id from projects'),
    );
    expect(await agentTools(deps, rows[0]!.id)).toHaveLength(1);
    expect((await ask(anaCookie, 'DELETE', at('errors'))).status).toBe(204);
    expect(await names()).toEqual(['VISITS_TO']);
    expect((await ask(anaCookie, 'DELETE', `/v1/tools/${both}`)).code).toBe('tool_in_use');
    await ask(anaCookie, 'DELETE', at('audience'));
    expect((await ask(anaCookie, 'DELETE', `/v1/tools/${both}`)).status).toBe(204);
  });

  it('leaves nothing behind when a choice fails half-way, and keeps the one before (045 C4)', async () => {
    await project('shop');
    places = [{ id: 'd1', name: 'mail.example' }];
    const tool = await connect('post');
    const url = '/v1/projects/shop/tools/email';
    await ask(anaCookie, 'PUT', url, { tool, sender: 'hi@mail.example' });
    const id = (await withSystem(db, (c) => c.query<{ id: string }>('select id from projects')))
      .rows[0]!.id;
    const before = await secretValues(deps.secrets, ana.id, id);
    const failed = await ask(anaCookie, 'PUT', url, { tool, sender: 'half@mail.example' });
    expect(failed.code).toBe('tool_unreachable');
    expect([...mailKeys.keys()]).toEqual(['k1']);
    expect(await secretValues(deps.secrets, ana.id, id)).toEqual(before);
    const { choices } = JSON.parse(
      (await ask(anaCookie, 'GET', '/v1/projects/shop/tools')).text,
    ) as ProjectToolsResponse;
    expect(choices[0]!.sender).toBe('hi@mail.example');
  });

  it('gives each version its own payment key, and has the tool call it (047 C1, C2, C7, C8)', async () => {
    await project('shop');
    const link = (keys: object) => ask(anaCookie, 'POST', '/v1/tools', { kind: 'pay', ...keys });
    expect((await link({})).code).toBe('tool_invalid');
    expect((await link({ key: 'test-1' })).code).toBe('tool_key_mode');
    const { id: tool } = JSON.parse((await link({ testKey: 'test-1' })).text) as { id: string };
    expect((await list()).accounts[0]!.modes).toEqual(['test']);
    const url = '/v1/projects/shop/tools/payment';
    const { rows } = await withSystem(db, (c) =>
      c.query<{ id: string }>('select id from projects'),
    );
    const projectId = rows[0]!.id;
    const sites: { development?: string; production?: string } = {};
    deps.addresses = async () => sites;
    const seen = async () => {
      const said = await ask(anaCookie, 'GET', '/v1/projects/shop/tools');
      expect(said.text).not.toMatch(/test-1|live-1/);
      return (JSON.parse(said.text) as ProjectToolsResponse).choices[0]!.bells;
    };
    expect((await ask(anaCookie, 'PUT', url, { tool })).status).toBe(204);
    const values = async (stage: 'development' | 'production') =>
      (await releaseSecrets(deps.secrets, ana.id, projectId, stage)) as unknown;
    const given = (key: string) => ({ PAYMENT_WITH: 'pay', PAYMENT_SECRET_KEY: key });
    expect(await values('development')).toMatchObject(given('test-1'));
    expect(JSON.stringify(await values('production'))).not.toContain('PAYMENT');
    expect(await seen()).toEqual([]);

    // The versions answer: the test one is told, the live one has no key yet.
    Object.assign(sites, { development: 'https://t.example', production: 'https://shop.example/' });
    await setBells(deps, ana.id, projectId);
    await setBells(deps, ana.id, projectId);
    const at = '/api/payments/webhook';
    expect([...bells]).toEqual([['development test-1', `https://t.example${at}`]]);
    expect(await seen()).toEqual([
      { scope: 'development', url: `https://t.example${at}`, set: true },
    ]);

    // The real key comes later: the test one stays, the application receives both.
    const replaced = await ask(anaCookie, 'PUT', `/v1/tools/${tool}/key`, { key: 'live-1' });
    expect(replaced.status).toBe(204);
    expect((await list()).accounts[0]!.modes).toEqual(['test', 'live']);
    expect(await values('development')).toMatchObject(given('test-1'));
    expect(await values('production')).toMatchObject(given('live-1'));
    expect([...bells.keys()].sort()).toEqual(['development test-1', 'production live-1']);

    // The site moves; the tool refuses: the person is given the address.
    sites.production = 'https://new.example';
    bellRefused = true;
    await setBells(deps, ana.id, projectId);
    bellRefused = false;
    expect((await seen())[1]).toEqual({
      scope: 'production',
      url: `https://new.example${at}`,
      set: false,
    });
    expect((await ask(anaCookie, 'DELETE', url)).status).toBe(204);
    expect(bells.size).toBe(0);
    expect(JSON.stringify(await values('development'))).not.toContain('PAYMENT');
    const journal = await withSystem(db, (c) => c.query('select * from journal'));
    expect(JSON.stringify(journal.rows)).not.toMatch(/test-1|live-1/);
    delete deps.addresses;
  });

  it('takes over the accounts kept before, two of a name included (045 C5)', async () => {
    const sql = await readFile(join(TOOLS_MIGRATIONS.dir, '0006_tool_roles.sql'), 'utf8');
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query('alter table tool_accounts drop constraint tool_accounts_label');
      await c.query("alter table tool_accounts add column category text not null default 'email'");
      for (const [label, category, age] of [
        ['Client', 'hosting', 3],
        ['Client', 'email', 2],
        ['Client 2', 'errors', 1],
      ])
        await c.query(
          `insert into tool_accounts (account_id, kind, category, label, sealed, identity, created_at)
           values ($1, 'alpha', $2, $3, 'x', 'me', now() - make_interval(days => $4))`,
          [ana.id, category, label, age],
        );
      await c.query(sql);
      const kept = await c.query<{ label: string }>(
        'select label from tool_accounts order by created_at',
      );
      expect(kept.rows.map((r) => r.label)).toEqual(['Client', 'Client 3', 'Client 2']);
    } finally {
      await c.query('rollback');
      c.release();
    }
  });

  it("creates and deletes a project's databases with the person's key, then fixes them (C7, C8)", async () => {
    const base = await connect('base', 'base-key');
    // The repository step is not under test: the databases come after it.
    projects.repositories = new Proxy({} as ProjectsDeps['repositories'], {
      get: () => async () => ({ fullName: 'ana/own', url: 'https://code.example/ana/own' }),
    });
    await createProject(projects, ana, { name: 'Own', starter: 'none', database: { tool: base } });
    expect((await databaseAccess(deps, await idOf('own')))?.key).toBe('base-key');
    await withSystem(db, async (c) => {
      const { projectId } = await idOf('own');
      await c.query(
        `insert into project_resources (project_id, account_id, step, external_id)
         values ($1, $2, 'database_staging', 'db-1') on conflict do nothing`,
        [projectId, ana.id],
      );
    });
    expect((await databaseAccess(deps, { databaseId: await stagingOf('own') }))?.place).toBe(
      'team',
    );
    expect(
      (await ask(anaCookie, 'PUT', '/v1/projects/own/tools/database', { tool: base })).code,
    ).toBe('tool_database_fixed');
    expect((await ask(anaCookie, 'DELETE', '/v1/projects/own/tools/database')).code).toBe(
      'tool_database_fixed',
    );
    created = [];
    await deleteProject(projects, ana, 'own', { confirm: 'own' });
    expect(created).toContain('deleted with base-key');

    await project('old');
    expect(await databaseAccess(deps, await idOf('old'))).toBeNull();
    // A place to choose, or someone else's account: no project is left behind.
    places = [...places, { id: 'two', name: 'Two' }];
    const several = await connect('base', 'base-two');
    for (const [who, tool] of [
      [ana, several],
      [ivo, base],
    ] as const)
      await expect(
        createProject(projects, who, { name: 'Lost', starter: 'none', database: { tool } }),
      ).rejects.toMatchObject({ code: who === ana ? 'tool_place_missing' : 'not_found' });
    const left = await withSystem(db, (c) => c.query("select 1 from projects where slug = 'lost'"));
    expect(left.rowCount).toBe(0);
  });

  const idOf = async (slug: string) => ({
    projectId: (
      await withSystem(db, (c) =>
        c.query<{ id: string }>('select id from projects where slug = $1', [slug]),
      )
    ).rows[0]!.id,
  });
  const stagingOf = async (slug: string) =>
    (
      await withSystem(db, (c) =>
        c.query<{ external_id: string }>(
          `select r.external_id from project_resources r join projects p on p.id = r.project_id
           where p.slug = $1 and r.step = 'database_staging'`,
          [slug],
        ),
      )
    ).rows[0]!.external_id;

  describe('what the agent of a project reads (038f)', () => {
    const calls: { address: string; key: string; tool: string; arguments: unknown }[] = [];
    let answer: () => Promise<{ text: string; failed: boolean }>;
    const read = (tool: string, needs?: 'place' | 'database'): AgentTool => ({
      name: tool,
      reads: 'things',
      ...(needs ? { needs } : {}),
      description: `Reads ${tool}.`,
      inputSchema: { type: 'object' },
      remote: (args, scope) =>
        args.wrong
          ? null
          : { name: `far_${tool}`, arguments: { of: needs ? scope[needs] : 'all' } },
    });
    const agentDeps = () => ({
      ...deps,
      hosts: deps.hosts.map((h) =>
        h.id === 'base'
          ? {
              ...h,
              agent: {
                address: 'https://mcp.base.example',
                tools: [read('tables', 'database'), read('docs')],
              },
            }
          : h.id === 'post'
            ? {
                ...h,
                agent: { address: 'https://mcp.post.example', tools: [read('mail', 'place')] },
              }
            : h,
      ),
      callMcp: async (input: (typeof calls)[number]) => {
        calls.push(input);
        return answer();
      },
    });

    async function linked(slug: string, database: string | null) {
      await project(slug);
      const tool = await connect('base', `key-of-${slug}`);
      return withSystem(db, async (c) => {
        const found = await c.query<{ id: string }>('select id from projects where slug = $1', [
          slug,
        ]);
        const id = found.rows[0]!.id;
        await c.query(
          `insert into project_tools (project_id, account_id, category, tool_id, place)
           values ($1, $2, 'database', $3, 'team')`,
          [id, ana.id, tool],
        );
        if (database)
          await c.query(
            `insert into project_resources (project_id, account_id, step, external_id)
             values ($1, $2, 'database_staging', $3)`,
            [id, ana.id, database],
          );
        return id;
      });
    }

    beforeEach(() => {
      calls.length = 0;
      answer = async () => ({ text: 'orders', failed: false });
    });

    it('offers the listed readings of the linked tools, on its own places only (C1, C2, C3)', async () => {
      const shop = await linked('shop', 'db-shop');
      const blog = await linked('blog', null);
      const names = async (id: string) => (await agentTools(agentDeps(), id)).map((t) => t.name);
      expect(await names(shop)).toEqual(['tables', 'docs']);
      // No database yet: nothing to read in it.
      expect(await names(blog)).toEqual(['docs']);

      const said = await callAgentTool(agentDeps(), shop, 'tables', { of: 'db-blog' });
      expect(said).toEqual({ text: expect.stringContaining('orders'), failed: false });
      expect(calls).toEqual([
        {
          address: 'https://mcp.base.example',
          key: 'key-of-shop',
          tool: 'far_tables',
          arguments: { of: 'db-shop' },
        },
      ]);
      for (const name of ['mail', 'far_tables', 'run_sql'])
        expect((await callAgentTool(agentDeps(), shop, name, {})).failed, name).toBe(true);
      expect((await callAgentTool(agentDeps(), shop, 'docs', { wrong: true })).failed).toBe(true);
      expect(calls).toHaveLength(1);
    });

    it('stops at the next call once the person closes it, theirs only (C5)', async () => {
      const shop = await linked('shop', 'db-shop');
      const path = '/v1/projects/shop/tools/database/agent';
      expect((await ask(ivoCookie, 'PUT', path, { on: false })).status).toBe(404);
      expect((await ask(anaCookie, 'PUT', path, { on: 'no' })).status).toBe(422);
      expect(
        (await ask(anaCookie, 'PUT', '/v1/projects/shop/tools/email/agent', { on: true })).status,
      ).toBe(404);
      expect((await ask(anaCookie, 'PUT', path, { on: false })).status).toBe(204);
      expect(await agentTools(agentDeps(), shop)).toEqual([]);
      expect((await callAgentTool(agentDeps(), shop, 'tables', {})).text).toMatch(/not open/);
      expect(calls).toEqual([]);
    });

    it('never gives the key, cuts what is too long, and says a failure in a sentence (C4, C6, C7)', async () => {
      const shop = await linked('shop', 'db-shop');
      answer = async () => ({ text: `key-of-shop ${'x'.repeat(30_000)}`, failed: false });
      const long = await callAgentTool(agentDeps(), shop, 'tables', {});
      expect(long.text).not.toContain('key-of-shop');
      expect(long.text.length).toBeLessThan(20_300);
      expect(long.text).toMatch(/Cut by Pono: \d+ more/);
      for (const [code, words] of [
        ['refused', /refuses the person's key/],
        ['unreachable', /does not answer/],
      ] as const) {
        answer = async () => {
          throw Object.assign(new Error('key-of-shop'), { code });
        };
        const said = await callAgentTool(agentDeps(), shop, 'tables', {});
        expect(said.failed).toBe(true);
        expect(said.text).toMatch(words);
        expect(said.text).not.toContain('key-of-shop');
      }
    });
  });
});
