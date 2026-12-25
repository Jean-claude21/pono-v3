import {
  askSignIn,
  callMcpTool,
  endSignIn,
  finishSignIn,
  listMcpTools,
  renewSignIn,
  type SignInAsked,
} from '@pono/platform';
import { GESTURES_MAX } from './gestures.ts';
import type { ToolAccess, ToolHost, ToolProblem } from './ports.ts';

const failed = (code: ToolProblem) => Object.assign(new Error(code), { code });
const SIGN_IN: Record<string, ToolProblem> = {
  sign_in_unavailable: 'tool_sign_in_unavailable',
  sign_in_refused: 'tool_sign_in_refused',
  sign_in_ended: 'tool_sign_in_ended',
  address_refused: 'tool_address_refused',
};
const said = (error: { code?: string }): never => {
  throw failed(SIGN_IN[error.code ?? ''] ?? 'tool_unreachable');
};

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
      signIn: {
        begin: (input) => askSignIn({ ...input, fetch: options.fetch, name: 'Pono' }).catch(said),
        finish: ({ asked, ...input }) =>
          finishSignIn({ ...input, asked: asked as SignInAsked, fetch: options.fetch }).catch(said),
        renew: (signed) => renewSignIn(options.fetch, signed).catch(said),
        end: (signed) => endSignIn(options.fetch, signed),
      },
    },
  };
}
