import { describe, expect, it } from 'vitest';
import { neonTool } from './tool.ts';

describe('the database account (038d)', () => {
  it('gives its organisations, or why not', async () => {
    const tool = (status: number, body: unknown) =>
      neonTool({ fetch: async () => Response.json(body, { status }) });
    const access = { key: 'k', address: null };
    expect(
      await tool(200, { organizations: [{ id: 'org-1', name: 'Studio' }] }).probe(access),
    ).toEqual({ identity: 'Studio', places: [{ id: 'org-1', name: 'Studio' }] });
    await expect(tool(401, {}).probe(access)).rejects.toMatchObject({ code: 'tool_key_refused' });
  });
});
