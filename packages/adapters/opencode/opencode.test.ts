import { describe, expect, it } from 'vitest';
import { openCodeRuntime } from './index.ts';

const runtime = openCodeRuntime({
  baseUrl: 'https://models.test/llm/v1',
  keyVariable: 'MODEL_KEY',
});
const config = JSON.parse(runtime.included.environment().OPENCODE_CONFIG_CONTENT!) as {
  permission: Record<string, string>;
  provider: { included: { options: { baseURL: string; apiKey: string } } };
};

describe('OpenCode with the included model', () => {
  it('asks before every command, so that Pono decides', () => {
    expect(config.permission).toMatchObject({ bash: 'ask', webfetch: 'deny', websearch: 'deny' });
  });

  it('names the key by its file, never by its value', () => {
    expect(config.provider.included.options).toEqual({
      baseURL: 'https://models.test/llm/v1',
      apiKey: '{file:~/.pono/included-model}',
    });
    expect(runtime.included.prepare).toContain('"$MODEL_KEY" > ~/.pono/included-model');
    expect(runtime.included.network).toEqual(['models.test']);
  });

  it('knows a spent trial from any other error', () => {
    const spent = 'Internal error: Instance budget exhausted. Raise the monthly cap to continue.';
    expect(runtime.included.isSpent({ code: -32603, message: spent })).toBe(true);
    expect(runtime.included.isSpent({ code: -32603, message: 'Internal error' })).toBe(false);
    expect(runtime.included.isSpent(null)).toBe(false);
  });

  it('gets nothing through the relay', async () => {
    expect(runtime.modelPaths).toEqual([]);
    expect((await runtime.forward()).status).toBe(403);
  });
});
