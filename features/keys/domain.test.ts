import { describe, expect, it } from 'vitest';
import { checkConnection, isAgent, sealContext } from './domain.ts';

const CLAUDE = `sk-ant-oat01-${'a'.repeat(40)}`;
const CODEX = JSON.stringify({
  OPENAI_API_KEY: null,
  tokens: { refresh_token: 'r', access_token: 'a', id_token: 'i', account_id: 'x' },
  last_refresh: '2026-12-18T00:00:00Z',
});

describe('keys domain', () => {
  it('accepts a Claude subscription token, trimmed (C2)', () => {
    expect(checkConnection('claude', `  ${CLAUDE}\n`)).toEqual({ ok: true, value: CLAUDE });
  });

  it('refuses an API key and anything that is not a subscription token (C2)', () => {
    expect(checkConnection('claude', `sk-ant-api03-${'b'.repeat(40)}`)).toEqual({
      ok: false,
      problem: 'api_key_refused',
    });
    expect(checkConnection('claude', 'hello')).toEqual({
      ok: false,
      problem: 'not_a_subscription_token',
    });
  });

  it('accepts a Codex ChatGPT sign-in file, refuses one holding an API key (C2)', () => {
    expect(checkConnection('codex', CODEX).ok).toBe(true);
    expect(
      checkConnection('codex', JSON.stringify({ OPENAI_API_KEY: 'sk-proj-x', tokens: null })),
    ).toEqual({ ok: false, problem: 'api_key_refused' });
    expect(checkConnection('codex', '{"tokens":{}}')).toEqual({
      ok: false,
      problem: 'not_a_codex_file',
    });
    expect(checkConnection('codex', 'not json')).toEqual({
      ok: false,
      problem: 'not_a_codex_file',
    });
  });

  it('knows its agents and binds a sealed value to account and agent', () => {
    expect(isAgent('claude')).toBe(true);
    expect(isAgent('gemini')).toBe(false);
    expect(sealContext('a', 'claude')).not.toBe(sealContext('a', 'codex'));
  });
});
