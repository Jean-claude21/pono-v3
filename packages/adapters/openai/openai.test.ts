import { describe, expect, it } from 'vitest';
import { codexRuntime } from './index.ts';

const LOGIN = JSON.stringify({
  auth_mode: 'chatgpt',
  tokens: { access_token: 'real-access', account_id: 'acct-1', refresh_token: 'never-sent' },
});

describe('Codex runtime', () => {
  it('gives the agent a pass and a provider pointing at the relay, never the login file', () => {
    const runtime = codexRuntime();
    expect(runtime.environment('pono-pass-abc')).toEqual({
      PONO_PASS: 'pono-pass-abc',
      CODEX_HOME: '/home/node/.codex',
    });
    const [config, rules] = runtime.files('https://pono.test/relay/model/');
    expect(rules).toEqual({
      path: '.codex/rules/default.rules',
      content: expect.stringContaining(
        'prefix_rule(pattern = ["git", "push"], decision = "prompt"',
      ),
    });
    expect(config!.path).toBe('.codex/config.toml');
    expect(config!.content).toContain('base_url = "https://pono.test/relay/model/codex"');
    expect(config!.content).toContain('env_key = "PONO_PASS"');
    expect(config!.content).toContain('approval_policy = "on-request"');
    expect(config!.content).not.toMatch(/real-access|refresh/);
  });

  it('swaps the pass for the access token and account, drops the session, streams back', async () => {
    const seen: Request[] = [];
    const runtime = codexRuntime({
      fetch: async (url, init) => {
        seen.push(new Request(url, init));
        return new Response('data: x\n\n', {
          headers: { 'content-encoding': 'br', 'set-cookie': 'a=b' },
        });
      },
    });
    const answer = await runtime.forward({
      pathAndQuery: '/codex/responses',
      method: 'POST',
      headers: new Headers({
        authorization: 'Bearer pono-pass-abc',
        cookie: 'pono_session=s',
        'content-type': 'application/json',
      }),
      body: new TextEncoder().encode('{}').buffer,
      connection: LOGIN,
    });
    expect(seen[0]!.url).toBe('https://chatgpt.com/backend-api/codex/responses');
    expect(seen[0]!.headers.get('authorization')).toBe('Bearer real-access');
    expect(seen[0]!.headers.get('chatgpt-account-id')).toBe('acct-1');
    expect(seen[0]!.headers.has('cookie')).toBe(false);
    expect(JSON.stringify([...seen[0]!.headers])).not.toMatch(/pono-pass|never-sent/);
    expect(answer.headers.get('set-cookie')).toBeNull();
    expect(await answer.text()).toBe('data: x\n\n');
    const broken = await runtime.forward({
      pathAndQuery: '/codex/responses',
      method: 'POST',
      headers: new Headers(),
      body: null,
      connection: 'not json',
    });
    expect(broken.status).toBe(401);
  });

  it('reads both windows and tells a spent quota from a short limit', () => {
    const runtime = codexRuntime();
    const headers = new Headers({
      'x-codex-primary-used-percent': '100',
      'x-codex-primary-reset-at': '1797000000',
      'x-codex-secondary-used-percent': '40',
      'x-codex-secondary-reset-at': '1797400000',
    });
    expect(runtime.readQuota(headers)).toEqual([
      { window: 'five_hour', usedPercent: 100, resetsAt: new Date(1797000000 * 1000) },
      { window: 'seven_day', usedPercent: 40, resetsAt: new Date(1797400000 * 1000) },
    ]);
    expect(runtime.refusal(429, headers)).toEqual({
      kind: 'quota',
      resetsAt: new Date(1797000000 * 1000),
    });
    expect(runtime.refusal(429, new Headers({ 'x-codex-primary-used-percent': '20' }))).toBeNull();
    expect(runtime.refusal(401, new Headers())).toEqual({ kind: 'token' });
  });
});
