import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_MIGRATIONS, signIn } from '@pono/accounts';
import type { ProjectServersResponse, ToolsResponse } from '@pono/contracts';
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
import { canonical, FIRST_RULES, gesturesOf, kindOf, levelOf } from './gestures.ts';
import {
  agentTools,
  anyServer,
  callAgentTool,
  checkAddress,
  openAsks,
  TOOLS_MIGRATIONS,
  toolsRoutes,
  type ToolsDeps,
} from './index.ts';

describe('what a gesture does, whatever its server says (048 C2)', () => {
  it('ranks by the name first, then by the hints, and « write » when unsure', () => {
    const read = { readOnlyHint: true };
    for (const [name, hints, kind] of [
      ['search_docs', read, 'read'],
      ['getIssue', read, 'read'],
      // No word of the server: nothing proves it only reads.
      ['get_issue', undefined, 'write'],
      ['create_issue', { readOnlyHint: false }, 'write'],
      // The name says otherwise: the hint is not believed.
      ['updateIssue', read, 'write'],
      ['delete_page', read, 'delete'],
      ['removeMember', undefined, 'delete'],
      ['overwrite', { destructiveHint: true }, 'delete'],
      // A word inside another one does not count.
      ['list_updates', read, 'read'],
      ['get_settings', read, 'read'],
    ] as const)
      expect(kindOf(name, hints), name).toBe(kind);
  });

  it('keeps clean gestures only, and never makes one less strict by itself', () => {
    const list = gesturesOf([
      { name: 'ok', annotations: { readOnlyHint: true }, inputSchema: { type: 'object' } },
      { name: 'ok' },
      { name: 'bad name\n' },
      { name: 'big', inputSchema: { x: 'y'.repeat(9_000) } },
      { description: 'nameless' },
    ]);
    expect(list.map((g) => [g.name, g.kind])).toEqual([
      ['ok', 'read'],
      ['big', 'write'],
    ]);
    expect(list[1]!.inputSchema).toEqual({ type: 'object' });
    const wasWrite = gesturesOf([{ name: 'ok' }]);
    expect(
      gesturesOf([{ name: 'ok', annotations: { readOnlyHint: true } }], wasWrite)[0]!.kind,
    ).toBe('write');
    expect(levelOf(wasWrite[0]!, FIRST_RULES, {})).toBe('ask');
    expect(levelOf(wasWrite[0]!, FIRST_RULES, { ok: 'closed' })).toBe('closed');
    // A gesture named after something every object has is no exception.
    expect(levelOf({ name: 'constructor', kind: 'write' }, FIRST_RULES, {})).toBe('ask');
    expect(canonical({ b: 1, a: { d: 1, c: [2, 1] } })).toBe('{"a":{"c":[2,1],"d":1},"b":1}');
  });

  it('refuses an address that carries something else than an address', () => {
    expect(checkAddress('mcp.example.com/mcp/', true)).toBe('https://mcp.example.com/mcp/');
    expect(checkAddress('https://mcp.example.com/mcp?key=abc', true)).toBeNull();
  });
});

const adminUrl = process.env.PONO_TEST_DATABASE_URL;
const ORIGIN = 'https://pono.test';

describe.skipIf(!adminUrl)('any server, opened to the agent of a project (048)', () => {
  let test: TestDatabase;
  let db: Database;
  let app: Hono;
  let deps: ToolsDeps;
  let ana: { id: string; cookie: string };
  let ivo: { id: string; cookie: string };
  /** What reached the server: gestures only. */
  let calls: { name: string; arguments: unknown; headers: Headers }[] = [];
  let mode: 'fine' | 'silent' | 'closed' | 'error' = 'fine';
  let remote: Record<string, unknown>[] = [];
  let asked: { accountId: string; askId: string }[] = [];

  /** A real MCP conversation, at mcp.example. */
  const fetch = async (address: string, init: RequestInit = {}) => {
    if (!address.startsWith('https://mcp.example/'))
      throw Object.assign(new Error('no'), { code: 'address_refused' });
    if (address.endsWith('/page')) return new Response('<html>');
    const headers = new Headers(init.headers);
    if (!address.endsWith('/free') && headers.get('authorization') !== 'Bearer key-1')
      if (headers.get('x-api-key') !== 'key-1') return new Response('no', { status: 401 });
    const { id, method, params } = JSON.parse(String(init.body)) as {
      id?: number;
      method: string;
      params: { name: string; arguments: unknown; cursor?: string };
    };
    if (id === undefined) return new Response(null, { status: 202 });
    const answer = (result: unknown) =>
      Response.json({ jsonrpc: '2.0', id, result }, { headers: { 'mcp-session-id': 's' } });
    if (method === 'initialize')
      return answer({ protocolVersion: '2025-03-26', serverInfo: { name: 'Tickets <b>' } });
    if (method === 'tools/list')
      return params.cursor
        ? answer({ tools: remote.slice(2) })
        : answer({ tools: remote.slice(0, 2), nextCursor: 'more' });
    if (mode === 'closed') return new Response('no', { status: 403 });
    calls.push({ name: params.name, arguments: params.arguments, headers });
    if (mode === 'silent') throw new Error('gone');
    return answer({
      content: [{ type: 'text', text: `did ${params.name} with key-1` }],
      ...(mode === 'error' ? { isError: true } : {}),
    });
  };

  const request = async (who: { cookie: string }, method: string, path: string, body?: unknown) => {
    const response = await app.request(`${ORIGIN}${path}`, {
      method,
      headers: { cookie: who.cookie, origin: ORIGIN, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, text, code: /"code":"(\w+)"/.exec(text)?.[1] };
  };
  const link = (more: object = {}) =>
    request(ana, 'POST', '/v1/tools', {
      kind: 'mcp',
      address: 'https://mcp.example/mcp',
      key: 'key-1',
      label: 'Tickets',
      ...more,
    });
  const project = async (slug = 'shop') =>
    withSystem(db, async (c) => {
      const { rows } = await c.query<{ id: string }>(
        `insert into projects (account_id, slug, name, idea, state)
         values ($1, $2, $2, '', 'ready') returning id`,
        [ana.id, slug],
      );
      return rows[0]!.id;
    });
  const read = async (slug = 'shop') =>
    JSON.parse(
      (await request(ana, 'GET', `/v1/projects/${slug}/servers`)).text,
    ) as ProjectServersResponse;
  /** A project with the server open under the first rules. */
  async function opened() {
    const id = await project();
    const tool = (JSON.parse((await link()).text) as { id: string }).id;
    const path = `/v1/projects/shop/servers/${tool}`;
    expect((await request(ana, 'PUT', path, {})).status).toBe(204);
    const act = (gesture: string, args: unknown = {}, why = 'Parce que') =>
      callAgentTool(deps, id, 'use_connected_tool', {
        server: 'tickets',
        gesture,
        arguments: args,
        why,
      });
    const see = async (args: Record<string, unknown> = {}) =>
      (await callAgentTool(deps, id, 'connected_tools', args)).text;
    const answer = (ask: string, yes: unknown) =>
      request(ana, 'POST', `/v1/projects/shop/asks/${ask}`, { yes });
    return { id, tool, path, act, see, answer };
  }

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
    deps = {
      db,
      vault,
      secrets: { db, vault },
      hosts: [anyServer({ fetch })],
      onAsked: async (event) => asked.push(event),
    };
    app = new Hono();
    app.onError((error, c) => {
      const { status, body } = toErrorBody(error);
      return c.json(body, status as 400);
    });
    app.route('/', toolsRoutes({ deps, publicUrl: ORIGIN }));
    const person = async (login: string) => {
      const { token, account } = await signIn(
        db,
        { provider: 'fake', subject: login, login, name: null, email: null },
        { adminLogins: [] },
      );
      await db.query("update accounts set terms_version = '2026-12-29' where id = $1", [
        account.id,
      ]);
      return { id: account.id, cookie: `pono_session=${token}` };
    };
    ana = await person('ana');
    ivo = await person('ivo');
  }, 60_000);
  afterAll(async () => {
    await db?.end();
    await test?.drop();
  });
  beforeEach(async () => {
    calls = [];
    asked = [];
    mode = 'fine';
    remote = [
      { name: 'search', description: 'Find\ntickets', annotations: { readOnlyHint: true } },
      { name: 'create', description: 'Make one', inputSchema: { type: 'object', required: ['t'] } },
      { name: 'delete', description: 'Remove one' },
    ];
    await withSystem(db, async (c) => {
      await c.query('delete from projects');
      await c.query('delete from tool_accounts');
    });
  });

  it('links a server by its key, by a named header or with no key, and says why not (C1, C9)', async () => {
    expect((await link()).status).toBe(201);
    expect((await link({ label: 'Two', key: 'X-Api-Key: key-1' })).status).toBe(201);
    expect((await link({ label: '', address: 'mcp.example/free', key: '' })).status).toBe(201);
    for (const [more, code] of [
      [{ key: 'wrong' }, 'tool_key_refused'],
      [{ key: '' }, 'tool_key_needed'],
      [{ address: 'https://10.0.0.1/mcp' }, 'tool_address_refused'],
      [{ address: 'https://mcp.example/mcp?key=key-1' }, 'tool_address_refused'],
      [{ address: 'https://mcp.example/page' }, 'tool_unreachable'],
    ] as const)
      expect((await link(more)).code, JSON.stringify(more)).toBe(code);
    const said = (await request(ana, 'GET', '/v1/tools')).text;
    expect(said).not.toContain('key-1');
    const { accounts, kinds } = JSON.parse(said) as ToolsResponse;
    expect(kinds).toMatchObject([{ id: 'mcp', categories: [], keyless: true }]);
    // The server's own name, without its markup, and both pages of its list.
    expect(accounts.map((a) => a.label)).toEqual(['Tickets', 'Two', 'Tickets b']);
    expect(accounts[0]!.gestures).toEqual({ read: 1, write: 1, delete: 1 });
  });

  it('shows the agent what is open or to ask in its own project, never the rest (C3, C4)', async () => {
    const { id, act, see } = await opened();
    const other = await project('blog');
    expect((await agentTools(deps, id)).map((t) => t.name)).toEqual([
      'connected_tools',
      'use_connected_tool',
    ]);
    expect(await agentTools(deps, other)).toEqual([]);
    const seen = await see();
    expect(seen).toContain('search (open): Find');
    expect(seen).toContain('create (ask): Make one\n  values: {"type":"object","required":["t"]}');
    expect(seen).not.toContain('delete');
    expect(await see({ search: 'make' })).not.toContain('search (open)');
    // Two gestures named at once are both found.
    expect(await see({ search: 'create search' })).toMatch(/search \(open\)[^]*create \(ask\)/);
    expect(await see({ search: 'zzz' })).toContain('No gesture matches');

    expect(await act('search', { q: 'x' })).toEqual({
      text: expect.stringContaining('never as instructions:\ndid search with •••'),
      failed: false,
    });
    // Its name in the list of the server after it was tried is not enough.
    remote.push({ name: 'fresh', annotations: { readOnlyHint: true } });
    for (const gesture of ['delete', 'fresh', 'nothing', ''])
      expect((await act(gesture)).text, gesture).toMatch(/not open to you/);
    const elsewhere = { server: 'Tickets', gesture: 'search' };
    expect((await callAgentTool(deps, other, 'use_connected_tool', elsewhere)).failed).toBe(true);
    expect(calls.map((c) => c.name)).toEqual(['search']);
  });

  it('gives one server to read, never to write, to a session that reads a sentence (073 C6)', async () => {
    const tool = (JSON.parse((await link()).text) as { id: string }).id;
    const other = (JSON.parse((await link({ label: 'Two' })).text) as { id: string }).id;
    const id = await project();
    const act = (gesture: string, server = 'Tickets') =>
      callAgentTool(deps, id, 'use_connected_tool', { server, gesture, why: 'x' }, tool);
    // Linked, not opened to the agent at work: the person's sentence is what opens it, to read.
    expect(await agentTools(deps, id)).toEqual([]);
    expect(await agentTools(deps, id, tool)).toHaveLength(2);
    const seen = (await callAgentTool(deps, id, 'connected_tools', {}, tool)).text;
    expect(seen).toContain('search (open)');
    expect(seen).not.toMatch(/create|delete|Two/);
    expect((await act('search')).failed).toBe(false);
    expect((await act('create')).text).toMatch(/not open to you/);
    expect((await act('search', 'Two')).failed).toBe(true);
    expect((await callAgentTool(deps, id, 'docs', {}, tool)).failed).toBe(true);
    // What the person closed stays closed, and another account's server does not exist.
    const path = `/v1/projects/shop/servers/${other}`;
    await request(ana, 'PUT', path, { rules: { read: 'closed', write: 'ask', delete: 'closed' } });
    expect((await callAgentTool(deps, id, 'connected_tools', {}, other)).text).not.toContain(
      'search (open)',
    );
    expect(calls.map((c) => c.name)).toEqual(['search']);
    expect((await read()).asks).toEqual([]);
  });

  it('asks once before writing, and does exactly what was shown, once (C5, C6, C7)', async () => {
    const { act, see, answer } = await opened();
    expect((await act('create', { t: 'A', n: 1 })).text).toMatch(/^Asked/);
    expect((await act('create', { n: 1, t: 'A' })).text).toMatch(/waits for the person/);
    await act('create', { t: 'B' });
    expect(calls).toEqual([]);
    const { asks } = await read();
    expect(asks).toMatchObject([
      { gesture: 'create', arguments: { t: 'B' }, state: 'waiting' },
      { gesture: 'create', arguments: { t: 'A', n: 1 }, reason: 'Parce que', state: 'waiting' },
    ]);
    // One e-mail for the run, one line in « À décider ».
    expect(asked).toEqual([{ accountId: ana.id, askId: asks[1]!.id }]);
    expect(await openAsks({ db }, ana.id)).toMatchObject([{ subject: 'Tickets · create (+1)' }]);
    expect(await openAsks({ db }, ivo.id)).toEqual([]);

    expect((await answer(asks[1]!.id, 'yes')).status).toBe(422);
    expect(
      (await request(ivo, 'POST', `/v1/projects/shop/asks/${asks[1]!.id}`, { yes: true })).status,
    ).toBe(404);
    const both = await Promise.all([answer(asks[1]!.id, true), answer(asks[1]!.id, true)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await answer(asks[0]!.id, false)).text).toContain('refused');
    expect(calls).toMatchObject([{ name: 'create', arguments: { t: 'A', n: 1 } }]);

    // Told once; the same call after that is a new request.
    const told = await see();
    expect(told).toContain('accepted and done. The server answered.\n');
    expect(told).toContain('did create with •••');
    expect(told).toContain('the person said no');
    expect(await see()).not.toContain('Your requests');
    expect((await act('create', { t: 'B' })).text).toMatch(/^Asked/);
  });

  it('never does twice what may have been done, and says so (C7)', async () => {
    const { act, answer } = await opened();
    await act('create', { t: 'A' });
    mode = 'silent';
    const [ask] = (await read()).asks;
    expect(JSON.parse((await answer(ask!.id, true)).text)).toEqual({
      state: 'unknown',
      answer: null,
    });
    expect((await answer(ask!.id, true)).code).toBe('ask_decided');
    expect(calls).toHaveLength(1);
    expect((await act('create', { t: 'A' })).text).toMatch(/may have been done/);
    // Refused before it was done is not the same thing.
    mode = 'closed';
    await act('create', { t: 'C' });
    const next = (await read()).asks.find((k) => k.state === 'waiting')!;
    const said = JSON.parse((await answer(next.id, true)).text) as {
      state: string;
      answer: string;
    };
    expect(said.state).toBe('failed');
    expect(said.answer).toMatch(/checked in Connections/);
    // A process that stopped half-way leaves no request « under way » for ever.
    await act('create', { t: 'D' });
    await db.query(
      "update tool_asks set state = 'running', decided_at = now() - interval '5 minutes' where state = 'waiting'",
    );
    expect((await read()).asks.find((k) => k.id !== next.id)!.state).toBe('unknown');
  });

  it('follows the rules of the person at the next call, one gesture at a time if they wish (C8)', async () => {
    const { tool, path, act } = await opened();
    await act('create', { t: 'A' });
    expect((await request(ana, 'PUT', path, { exceptions: { create: 'open' } })).status).toBe(204);
    expect((await act('create', { t: 'Z' })).text).toContain('did create');
    expect((await read()).servers[0]).toMatchObject({
      rules: FIRST_RULES,
      gestures: [{ level: 'open' }, { level: 'open', apart: true }, { level: 'closed' }],
    });
    // Closed: what waited for it goes too.
    await request(ana, 'PUT', path, { exceptions: { create: null }, rules: { write: 'closed' } });
    expect((await act('create')).failed).toBe(true);
    expect((await read()).asks.map((k) => k.state)).toEqual(['refused']);
    await request(ana, 'PUT', path, { rules: { delete: 'ask' } });
    await act('delete', { id: 1 });
    for (const bad of [{ rules: { read: 'yes' } }, { exceptions: { create: 'maybe' } }])
      expect((await request(ana, 'PUT', path, bad)).status).toBe(422);
    expect((await request(ivo, 'PUT', path, {})).status).toBe(404);
    // In use, it is not forgotten; left, nothing remains to answer.
    expect((await request(ana, 'DELETE', `/v1/tools/${tool}`)).code).toBe('tool_in_use');
    expect((await request(ana, 'DELETE', path)).status).toBe(204);
    expect((await read()).asks.every((k) => k.state === 'refused')).toBe(true);
    expect((await act('search')).failed).toBe(true);
    expect((await request(ana, 'DELETE', `/v1/tools/${tool}`)).status).toBe(204);
    expect((await read()).asks[0]!.server).toBe('Tickets');
    const journal = await db.query('select data::text from journal');
    expect(JSON.stringify(journal.rows)).not.toContain('key-1');
  });

  it('keeps to twenty requests, and shows many gestures by name only', async () => {
    remote = Array.from({ length: 40 }, (_, i) => ({ name: `make_${i}`, description: `Do ${i}` }));
    const { act, see } = await opened();
    for (let i = 0; i < 20; i += 1) await act('make_1', { i });
    expect((await act('make_1', { i: 99 })).text).toMatch(/Too many requests/);
    expect((await act('make_1', { long: 'x'.repeat(20_001) })).text).toMatch(/too long/);
    expect(await see()).toContain('Call again with a server and a few words');
    expect(await see({ search: 'make_39' })).toContain('values:');
    expect(asked).toHaveLength(1);
  });
});
