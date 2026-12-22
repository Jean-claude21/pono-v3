import { describe, expect, it } from 'vitest';
import { coolifyTool } from './index.ts';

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
