import { describe, expect, it } from 'vitest';
import { monerooTool, stripeTool, type Fetch } from './index.ts';

function server(answer: (at: string, key: string, body: string) => Response | number) {
  const calls: { at: string; key: string; body: string }[] = [];
  const fetch: Fetch = async (url, init) => {
    const at = `${init?.method ?? 'GET'} ${url.replace(/^https:\/\//, '')}`;
    const key = (init!.headers as Record<string, string>).authorization!.replace('Bearer ', '');
    const body = init?.body ? decodeURIComponent(String(init.body)) : '';
    calls.push({ at, key, body });
    const said = answer(at, key, body);
    return typeof said === 'number' ? Response.json({}, { status: said }) : said;
  };
  return { fetch, calls };
}
const access = (live: string, test: string) => ({ key: `${live}\n${test}`, address: null });

describe('Moneroo as a tool (047)', () => {
  // As the real one answered on 2026-12-24: 404 for an unknown payment, 401 for an unknown key.
  const real = () => server((_at, key) => (key.endsWith('bad') ? 401 : 404));

  it('tries each key given, and says which modes it holds (C1)', async () => {
    const { fetch, calls } = real();
    const tool = monerooTool({ fetch });
    expect((await tool.probe(access('', 'pvk_sandbox_1'))).modes).toEqual(['test']);
    expect((await tool.probe(access('pvk_1', 'pvk_sandbox_1'))).modes).toEqual(['test', 'live']);
    expect(calls).toHaveLength(3);
    for (const [live, test, code] of [
      ['', 'pvk_sandbox_bad', 'tool_key_refused'],
      ['pvk_sandbox_1', '', 'tool_key_mode'],
      ['', 'pvk_1', 'tool_key_mode'],
    ] as const)
      await expect(tool.probe(access(live, test))).rejects.toMatchObject({ code });
    await expect(
      monerooTool({ fetch: server(() => 500).fetch }).probe(access('', 'pvk_sandbox_1')),
    ).rejects.toMatchObject({ code: 'tool_unreachable' });
  });

  it('gives each version its own key, never the other (C2)', async () => {
    const { payment } = monerooTool(real()).opens;
    const both = await payment.open(access('pvk_live', 'pvk_sandbox_1'));
    expect(both.values).toEqual({
      provider: { value: { development: 'moneroo', production: 'moneroo' } },
      key: {
        value: { development: 'pvk_sandbox_1', production: 'pvk_live' },
        host: 'api.moneroo.io',
      },
    });
    const test = await payment.open(access('', 'pvk_sandbox_1'));
    expect(test.values.key.value).toEqual({ development: 'pvk_sandbox_1' });
  });
});

describe('Stripe as a tool (047)', () => {
  const real = () =>
    server((at, key) =>
      key.endsWith('bad')
        ? 401
        : at.includes('/checkout/sessions')
          ? key.endsWith('weak')
            ? 403
            : Response.json({ data: [] })
          : at.includes('/account')
            ? key.startsWith('rk')
              ? 403
              : Response.json({ settings: { dashboard: { display_name: 'Ana' } } })
            : at.startsWith('DELETE')
              ? 404
              : Response.json({ id: 'we_1', secret: 'whsec_x' }),
    );

  it('tries each key given, a restricted one too (C1)', async () => {
    const tool = stripeTool(real());
    expect(await tool.probe(access('sk_live_1', 'sk_test_1'))).toMatchObject({
      identity: 'Ana',
      modes: ['test', 'live'],
    });
    expect(await tool.probe(access('', 'rk_test_1'))).toMatchObject({ identity: '' });
    for (const [live, test, code] of [
      ['', 'sk_test_bad', 'tool_key_refused'],
      ['', 'rk_test_weak', 'tool_key_limited'],
      ['sk_test_1', '', 'tool_key_mode'],
      ['pk_live_1', '', 'tool_key_refused'],
    ] as const)
      await expect(tool.probe(access(live, test))).rejects.toMatchObject({ code });
  });

  it('makes Stripe call the application with the key of its version, and stops it (C7)', async () => {
    const { fetch, calls } = real();
    const { bell } = stripeTool({ fetch }).opens.payment;
    const keys = access('sk_live_1', 'sk_test_1');
    const url = 'https://shop.example/api/payments/webhook';
    expect(await bell.set(keys, { scope: 'production', url })).toBe('we_1');
    expect(calls[0]).toMatchObject({
      at: 'POST api.stripe.com/v1/webhook_endpoints',
      key: 'sk_live_1',
    });
    expect(calls[0]!.body).toContain(`url=${url}`);
    expect(calls[0]!.body).toContain('enabled_events[]=checkout.session.completed');
    // Already gone counts as done.
    await bell.remove(keys, { scope: 'development', id: 'we_1' });
    expect(calls[1]).toMatchObject({
      at: 'DELETE api.stripe.com/v1/webhook_endpoints/we_1',
      key: 'sk_test_1',
    });
    await expect(
      bell.set(access('', 'sk_test_1'), { scope: 'production', url }),
    ).rejects.toMatchObject({ code: 'tool_key_mode' });
  });
});
