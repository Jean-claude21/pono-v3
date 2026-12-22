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
