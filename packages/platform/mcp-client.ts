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

/**
 * One call of one tool at a remote MCP server, with a key in its header (spec 038f). Never follows a
 * redirect: the key would go with it. 25 s for the whole exchange.
 */
export async function callMcpTool(input: {
  address: string;
  key: string;
  tool: string;
  arguments: Record<string, unknown>;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
}): Promise<{ text: string; failed: boolean }> {
  const http = input.fetch ?? ((url, init) => fetch(url, init));
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let session: string | null = null;

  async function send(id: number | null, method: string, params: unknown) {
    const response = await http(input.address, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${input.key}`,
        'mcp-protocol-version': PROTOCOL,
        ...(session ? { 'mcp-session-id': session } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', ...(id === null ? {} : { id }), method, params }),
    }).catch(() => {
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

  await send(1, 'initialize', {
    protocolVersion: PROTOCOL,
    capabilities: {},
    clientInfo: { name: 'pono', version: '1' },
  });
  await send(null, 'notifications/initialized', {});
  const answer = await send(2, 'tools/call', { name: input.tool, arguments: input.arguments });
  const result = answer?.result as
    { content?: { type: string; text?: string }[]; isError?: boolean } | undefined;
  if (!result) {
    const said = (answer?.error as { message?: string } | undefined)?.message ?? 'no result';
    return { text: said, failed: true };
  }
  const text = (result.content ?? []).flatMap((c) => (c.type === 'text' ? [c.text ?? ''] : []));
  return { text: text.join('\n'), failed: result.isError === true };
}
