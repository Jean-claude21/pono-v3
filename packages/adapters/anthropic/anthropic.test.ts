import { describe, expect, it } from 'vitest';
import { claudeCodeRuntime } from './index.ts';

describe('Claude Code runtime (C2, C6)', () => {
  it('points the agent at the relay with the pass, never a real token', () => {
    const env = claudeCodeRuntime().environment('pono-pass-abc', 'https://pono.test/relay/model/');
    expect(env).toEqual({
      CLAUDE_CODE_OAUTH_TOKEN: 'pono-pass-abc',
      ANTHROPIC_BASE_URL: 'https://pono.test/relay/model',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      DISABLE_AUTOUPDATER: '1',
    });
  });

  it('swaps the pass for the real token, drops the session, streams the answer', async () => {
    const seen: { url: string; headers: Headers; body: string }[] = [];
    const runtime = claudeCodeRuntime({
      fetch: async (url, init) => {
        seen.push({
          url,
          headers: new Headers(init?.headers),
          body: new TextDecoder().decode(init?.body as ArrayBuffer),
        });
        return new Response('data: x\n\n', {
          status: 200,
          headers: { 'content-type': 'text/event-stream', 'content-encoding': 'gzip' },
        });
      },
    });
    const answer = await runtime.forward({
      pathAndQuery: '/v1/messages?beta=true',
      method: 'POST',
      headers: new Headers({
        authorization: 'Bearer pono-pass-abc',
        'x-api-key': 'pono-pass-abc',
        cookie: 'pono_session=s',
        'anthropic-beta': 'oauth-2025-04-20',
        'x-forwarded-for': '10.0.0.1',
      }),
      body: new TextEncoder().encode('{"a":1}').buffer,
      connection: 'real-token',
    });
    expect(seen[0]!.url).toBe('https://api.anthropic.com/v1/messages?beta=true');
    expect(seen[0]!.headers.get('authorization')).toBe('Bearer real-token');
    expect(seen[0]!.headers.get('anthropic-beta')).toBe('oauth-2025-04-20');
    for (const gone of ['x-api-key', 'cookie', 'x-forwarded-for'])
      expect(seen[0]!.headers.has(gone)).toBe(false);
    expect(JSON.stringify([...seen[0]!.headers])).not.toContain('pono-pass');
    expect(seen[0]!.body).toBe('{"a":1}');
    expect(answer.headers.get('content-encoding')).toBeNull();
    expect(await answer.text()).toBe('data: x\n\n');
  });

  it('reads both subscription windows from an answer (values as measured)', () => {
    const quota = claudeCodeRuntime().readQuota(
      new Headers({
        'anthropic-ratelimit-unified-5h-utilization': '0.03',
        'anthropic-ratelimit-unified-5h-reset': '1797000000',
        'anthropic-ratelimit-unified-7d-utilization': '0.19',
        'anthropic-ratelimit-unified-7d-reset': '1797400000',
      }),
    );
    expect(quota).toEqual([
      { window: 'five_hour', usedPercent: 3, resetsAt: new Date(1797000000 * 1000) },
      { window: 'seven_day', usedPercent: 19, resetsAt: new Date(1797400000 * 1000) },
    ]);
    expect(claudeCodeRuntime().readQuota(new Headers())).toEqual([]);
  });

  it('tells a spent quota (with its reset) and a refused token apart from other answers', () => {
    const runtime = claudeCodeRuntime();
    const spent = new Headers({
      'anthropic-ratelimit-unified-status': 'rejected',
      'anthropic-ratelimit-unified-representative-claim': 'seven_day',
      'anthropic-ratelimit-unified-7d-reset': '1797400000',
    });
    expect(runtime.refusal(429, spent)).toEqual({
      kind: 'quota',
      resetsAt: new Date(1797400000 * 1000),
    });
    expect(runtime.refusal(401, new Headers())).toEqual({ kind: 'token' });
    expect(runtime.refusal(429, new Headers())).toBeNull(); // a short rate limit: the agent retries
    expect(runtime.refusal(200, spent)).toBeNull();
  });

  it('reads two facts only from the sign-in status (063)', () => {
    const { signIn } = claudeCodeRuntime();
    expect(
      signIn.readStatus(
        '{"loggedIn":true,"email":"ada@example.org","loginExpiresAt":"2027-06-01T00:00:00.000Z"}',
      ),
    ).toEqual({ signedIn: true, endsAt: new Date('2027-06-01T00:00:00.000Z') });
    // The answer seen in a real sandbox before any sign-in.
    expect(
      signIn.readStatus('{"loggedIn":false,"authMethod":"none","loginExpiresAt":null}'),
    ).toEqual({ signedIn: false, endsAt: null });
    expect(signIn.readStatus('no-program')).toEqual({ signedIn: false, endsAt: null });
  });

  it('reads a spent limit, a lost sign-in and the usage from the agent itself (063)', () => {
    const { signIn } = claudeCodeRuntime();
    const rateLimit = { status: 'rejected', rateLimitType: 'five_hour', resetsAt: 1797000000 };
    expect(
      signIn.readRefusal({
        code: -32003,
        message: 'Quota exceeded',
        data: { errorKind: 'rate_limit', rateLimit, resetsAt: '2027-01-01T10:00:00.000Z' },
      }),
    ).toEqual({ kind: 'quota', resetsAt: new Date('2027-01-01T10:00:00.000Z') });
    expect(
      signIn.readRefusal({ code: -32003, data: { errorKind: 'rate_limit', rateLimit } }),
    ).toEqual({ kind: 'quota', resetsAt: new Date(1797000000 * 1000) });
    expect(signIn.readRefusal({ code: -32000, message: 'Authentication required' })).toEqual({
      kind: 'token',
    });
    expect(signIn.readRefusal({ code: -32603, data: { errorKind: 'rate_limit' } })).toBeNull();
    expect(signIn.readRefusal(null)).toBeNull();
    const unifiedWindows = { seven_day: { utilization: 0.17, resetsAt: 1797588000 } };
    expect(signIn.readUsage({ _meta: { '_claude/rateLimit': { unifiedWindows } } })).toEqual([
      { window: 'seven_day', usedPercent: 17, resetsAt: new Date(1797588000 * 1000) },
    ]);
    expect(signIn.readUsage({ sessionUpdate: 'plan' })).toEqual([]);
  });
});
