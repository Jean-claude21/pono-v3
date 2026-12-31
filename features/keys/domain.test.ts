import { describe, expect, it } from 'vitest';
import { checkConnection, checkSecret, isAgent, sealContext } from './domain.ts';

const CLAUDE = `sk-ant-oat01-${'a'.repeat(40)}`;
const CODEX = JSON.stringify({
  OPENAI_API_KEY: null,
  tokens: { refresh_token: 'r', access_token: 'a', id_token: 'i', account_id: 'x' },
  last_refresh: '2026-12-18T00:00:00Z',
});

describe('keys domain', () => {
  it('checks what is pasted from the card alone, for an agent Pono does not know yet (069, C2)', () => {
    const token = {
      kind: 'token',
      pattern: /^plan-[a-z]{4}$/,
      refused: /^key-/,
      problem: 'not_that',
    } as const;
    expect(checkSecret(token, ' plan-abcd ')).toEqual({ ok: true, value: 'plan-abcd' });
    expect(checkSecret(token, 'key-abcd')).toEqual({ ok: false, problem: 'api_key_refused' });
    expect(checkSecret(token, 'other')).toEqual({ ok: false, problem: 'not_that' });
    const file = {
      kind: 'file',
      refusedField: 'auth.key',
      required: ['auth.refresh'],
      problem: 'not_the_file',
    } as const;
    expect(checkSecret(file, '{"auth":{"refresh":"r"}}').ok).toBe(true);
    expect(checkSecret(file, '{"auth":{"refresh":"r","key":"k"}}')).toEqual({
      ok: false,
      problem: 'api_key_refused',
    });
    for (const wrong of ['{"auth":{}}', 'null', 'nothing'])
      expect(checkSecret(file, wrong)).toEqual({ ok: false, problem: 'not_the_file' });
  });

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
