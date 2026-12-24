import { callMcpTool, listMcpTools } from '@pono/platform';
import { GESTURES_MAX } from './gestures.ts';
import type { ToolAccess, ToolHost, ToolProblem } from './ports.ts';

const failed = (code: ToolProblem) => Object.assign(new Error(code), { code });

/**
 * Any MCP server at an address the person gives (spec 048). `fetch` must refuse private addresses and
 * redirects. It belongs to no category: a project opens as many as it needs.
 */
export function anyServer(options: {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
}): ToolHost {
  const at = ({ key, address }: ToolAccess) => ({
    address: address ?? '',
    key,
    fetch: options.fetch,
  });
  return {
    id: 'mcp',
    name: 'MCP',
    categories: [],
    selfHosted: true,
    keyless: true,
    keyPage: '',
    async probe(access) {
      const found = await listMcpTools({ ...at(access), max: GESTURES_MAX }).catch(
        (error: { code?: string }) => {
          if (error.code === 'address_refused') throw failed('tool_address_refused');
          if (error.code !== 'refused') throw failed('tool_unreachable');
          throw failed(access.key ? 'tool_key_refused' : 'tool_key_needed');
        },
      );
      const name = (found.name ?? '').replace(/[^\p{L}\p{N}._()-]+/gu, ' ').trim();
      return {
        identity: name.slice(0, 50) || new URL(access.address ?? '').hostname,
        places: [],
        gestures: found.tools,
      };
    },
    server: {
      call: (access, input) =>
        callMcpTool({ ...at(access), tool: input.gesture, arguments: input.arguments }),
    },
  };
}
