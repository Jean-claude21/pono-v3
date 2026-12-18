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
      token: 'real-token',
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
});
