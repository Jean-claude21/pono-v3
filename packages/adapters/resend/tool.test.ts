import { describe, expect, it } from 'vitest';
import { resendTool } from './tool.ts';

const access = { key: 'k', address: null };

describe('the e-mail account (038d)', () => {
  it('sends only from verified domains', async () => {
    const probe = await resendTool({
      fetch: async () =>
        Response.json({
          data: [
            { id: 'd1', name: 'mail.example', status: 'verified' },
            { id: 'd2', name: 'new.example', status: 'pending' },
          ],
        }),
    }).probe(access);
    expect(probe).toEqual({
      identity: 'mail.example',
      places: [{ id: 'd1', name: 'mail.example' }],
    });
  });

  it('makes a key that only sends from one domain, and removes it', async () => {
    const calls: unknown[] = [];
    const tool = resendTool({
      fetch: async (url, init) => {
        calls.push([
          init!.method,
          new URL(url).pathname,
          init!.body && JSON.parse(String(init!.body)),
        ]);
        return init!.method === 'DELETE'
          ? new Response('', { status: 404 })
          : Response.json({ id: 'k1', token: 're_x' }, { status: 201 });
      },
    });
    const { email } = tool.opens;
    expect(
      await email.open(access, { name: 'pono-shop', place: 'd1', sender: 'hi@mail.example' }),
    ).toEqual({
      issuedId: 'k1',
      values: {
        key: { value: 're_x', host: 'api.resend.com' },
        sender: { value: 'hi@mail.example' },
      },
    });
    await email.close(access, 'k1');
    expect(calls).toEqual([
      ['POST', '/api-keys', { name: 'pono-shop', permission: 'sending_access', domain_id: 'd1' }],
      ['DELETE', '/api-keys/k1', undefined],
    ]);
  });

  it('tells a key that only sends from a wrong one (C1)', async () => {
    for (const [status, body, code] of [
      [401, { name: 'restricted_api_key', message: 'only send' }, 'tool_key_limited'],
      [400, { name: 'validation_error', message: 'API key is invalid' }, 'tool_key_refused'],
      [500, {}, 'tool_unreachable'],
    ] as const)
      await expect(
        resendTool({ fetch: async () => Response.json(body, { status }) }).probe(access),
      ).rejects.toMatchObject({ code });
  });
});
