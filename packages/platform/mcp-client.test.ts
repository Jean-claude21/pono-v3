import { describe, expect, it } from 'vitest';
import { callMcpTool } from './mcp-client.ts';

type Call = { method: string; headers: Headers; redirect: string | undefined; params: unknown };

/** A server that answers as the real ones do: a session, then plain text or events. */
function server(result: unknown, options: { events?: boolean; status?: number } = {}) {
  const calls: Call[] = [];
  const fetch = async (_url: string, init: RequestInit = {}) => {
    const body = JSON.parse(String(init.body)) as { id?: number; method: string; params: unknown };
    calls.push({
      method: body.method,
      headers: new Headers(init.headers),
      redirect: init.redirect,
      params: body.params,
    });
    if (options.status) return new Response('no', { status: options.status });
    if (body.id === undefined) return new Response(null, { status: 202 });
    const message = JSON.stringify({
      jsonrpc: '2.0',
      id: body.id,
      ...(body.method === 'initialize' ? { result: {} } : (result as object)),
    });
    const note = 'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/message"}\n\n';
    return new Response(options.events ? `${note}event: message\ndata: ${message}\n\n` : message, {
      headers: { 'mcp-session-id': 's1' },
    });
  };
  const call = () =>
    callMcpTool({
      address: 'https://mcp.example/mcp',
      key: 'k-1',
      tool: 'read',
      arguments: { a: 1 },
      fetch,
    });
  return { calls, call };
}

describe('one call at a remote MCP server (038f)', () => {
  it('opens a session, keeps it, and reads plain answers and events', async () => {
    const result = { result: { content: [{ type: 'text', text: 'one' }, { type: 'image' }] } };
    for (const events of [false, true]) {
      const { calls, call } = server(result, { events });
      expect(await call()).toEqual({ text: 'one', failed: false });
      expect(calls.map((c) => c.method)).toEqual([
        'initialize',
        'notifications/initialized',
        'tools/call',
      ]);
      expect(calls[2]!.headers.get('mcp-session-id')).toBe('s1');
      expect(calls[2]!.headers.get('authorization')).toBe('Bearer k-1');
      expect(calls[2]!.params).toEqual({ name: 'read', arguments: { a: 1 } });
      // The key never follows a redirect.
      expect(calls.every((c) => c.redirect === 'error')).toBe(true);
    }
  });

  it('says a refused tool, a refused key and a server that does not answer', async () => {
    expect(await server({ error: { code: 1, message: 'bad table' } }).call()).toEqual({
      text: 'bad table',
      failed: true,
    });
    await expect(server({}, { status: 401 }).call()).rejects.toMatchObject({ code: 'refused' });
    await expect(server({}, { status: 500 }).call()).rejects.toMatchObject({ code: 'unreachable' });
    await expect(server({}, { status: 500 }).call()).rejects.not.toThrow(/k-1/);
  });
});
