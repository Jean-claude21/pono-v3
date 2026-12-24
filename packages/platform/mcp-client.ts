const PROTOCOL = '2025-06-18';
const TIMEOUT_MS = 25_000;
const MAX_BYTES = 2_000_000;

export type McpFailure = 'refused' | 'unreachable';
const failure = (code: McpFailure, detail: string) =>
  Object.assign(new Error(`mcp: ${detail}`), { code });

/** The message of an answer, whether plain or sent as events. */
function messageOf(text: string, id: number): Record<string, unknown> | null {
  const parts = text
    .split(/\r?\n\r?\n/)
    .map((event) =>
      event
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n'),
    )
    .filter(Boolean);
  for (const part of parts.length ? parts : [text]) {
    try {
      const message = JSON.parse(part) as Record<string, unknown>;
      if (message.id === id) return message;
    } catch {
      // Another event, or no message at all.
    }
  }
  return null;
}

/** Headers that belong to the exchange itself: a key never replaces them. */
const HELD = /^(?:host|connection|content-|transfer-|accept|mcp-|cookie|origin|expect|upgrade)/i;

/**
 * How a key travels: as a bearer, or in the header written before it (`X-Api-Key: …`). `value` is the
 * part to hide wherever it comes back. An empty key sends nothing.
 */
export function mcpKey(key: string): { headers: Record<string, string>; value: string } {
  const named = /^([A-Za-z][A-Za-z0-9-]{0,60}):\s*(\S.*)$/.exec(key.trim());
  if (named && !HELD.test(named[1]!))
    return { headers: { [named[1]!.toLowerCase()]: named[2]! }, value: named[2]! };
  const value = key.trim().replace(/^Bearer\s+/i, '');
  return { headers: value ? { authorization: `Bearer ${value}` } : {}, value };
}

type McpFetch = (input: string, init?: RequestInit) => Promise<Response>;
interface McpServer {
  address: string;
  /** Empty for a server that asks none. */
  key: string;
  fetch?: McpFetch | undefined;
}

/** Opens a session at a remote MCP server; never follows a redirect: the key would go with it. */
async function open({ address, key, fetch: given }: McpServer) {
  const http: McpFetch = given ?? ((url, init) => fetch(url, init));
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let session: string | null = null;
  let protocol = PROTOCOL;
  let last = 0;

  async function send(id: number | null, method: string, params: unknown) {
    const response = await http(address, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: {
        ...mcpKey(key).headers,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': protocol,
        ...(session ? { 'mcp-session-id': session } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', ...(id === null ? {} : { id }), method, params }),
    }).catch((error: unknown) => {
      if ((error as { code?: unknown } | null)?.code === 'address_refused') throw error;
      throw failure('unreachable', 'no answer');
    });
    if ([401, 403].includes(response.status)) throw failure('refused', String(response.status));
    if (!response.ok) throw failure('unreachable', String(response.status));
    session = response.headers.get('mcp-session-id') ?? session;
    const text = await response.text().catch(() => {
      throw failure('unreachable', 'cut');
    });
    if (id === null) return null;
    const message = text.length > MAX_BYTES ? null : messageOf(text, id);
    if (!message) throw failure('unreachable', 'no message');
    return message;
  }
  const ask = (method: string, params: unknown) => send((last += 1), method, params);

  const hello = await ask('initialize', {
    protocolVersion: PROTOCOL,
    capabilities: {},
    clientInfo: { name: 'pono', version: '1' },
  });
  const said = hello?.result as
    { protocolVersion?: unknown; serverInfo?: { name?: unknown; title?: unknown } } | undefined;
  if (typeof said?.protocolVersion === 'string' && /^[\w.-]{1,40}$/.test(said.protocolVersion))
    protocol = said.protocolVersion;
  await send(null, 'notifications/initialized', {});
  const { title, name } = said?.serverInfo ?? {};
  return { ask, name: [title, name].find((n) => typeof n === 'string' && n) as string | undefined };
}

/**
 * One call of one tool at a remote MCP server (spec 038f). 25 s for the whole exchange. A failure with
 * `sent` came after the call left: the server may have done it.
 */
export async function callMcpTool(
  input: McpServer & { tool: string; arguments: Record<string, unknown> },
): Promise<{ text: string; failed: boolean }> {
  const { ask } = await open(input);
  const answer = await ask('tools/call', { name: input.tool, arguments: input.arguments }).catch(
    (error: unknown) => {
      throw Object.assign(error as Error, {
        sent: (error as { code?: unknown }).code === 'unreachable',
      });
    },
  );
  const result = answer?.result as
    | {
        content?: { type: string; text?: string }[];
        structuredContent?: unknown;
        isError?: boolean;
      }
    | undefined;
  if (!result) {
    const said = (answer?.error as { message?: string } | undefined)?.message ?? 'no result';
    return { text: said, failed: true };
  }
  const text = (result.content ?? []).flatMap((c) => (c.type === 'text' ? [c.text ?? ''] : []));
  if (!text.length && result.structuredContent) text.push(JSON.stringify(result.structuredContent));
  return { text: text.join('\n'), failed: result.isError === true };
}

/** A tool as its server describes it: nothing of it is trusted. */
export type RemoteTool = Record<string, unknown> & { name: string };

/** The tools a remote MCP server says it has, `max` at most, and the name it gives itself (048). */
export async function listMcpTools(
  input: McpServer & { max: number },
): Promise<{ name: string | null; tools: RemoteTool[] }> {
  const { ask, name } = await open(input);
  const tools: RemoteTool[] = [];
  let cursor: unknown;
  // A server that always gives a next page is left after ten.
  for (let page = 0; page < 10 && tools.length < input.max; page += 1) {
    const answer = await ask('tools/list', cursor ? { cursor } : {});
    const result = answer?.result as { tools?: unknown; nextCursor?: unknown } | undefined;
    if (!Array.isArray(result?.tools)) throw failure('unreachable', 'no list');
    for (const tool of result.tools as (Record<string, unknown> | null)[])
      if (typeof tool?.name === 'string') tools.push(tool as RemoteTool);
    cursor = result.nextCursor;
    if (!cursor) break;
  }
  return { name: name ?? null, tools: tools.slice(0, input.max) };
}
