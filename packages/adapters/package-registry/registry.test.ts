import { describe, expect, it } from 'vitest';
import { publicPackageRegistry } from './index.ts';

describe('the public package registry (075)', () => {
  it('sends names and versions only, and reads the flaws', async () => {
    const sent: { url: string; body: unknown }[] = [];
    const registry = publicPackageRegistry({
      fetch: async (url, init) => {
        sent.push({ url, body: JSON.parse(String(init?.body)) });
        return Response.json({
          tiny: [{ id: 1, url: 'https://a.example/1', title: 'Bad', severity: 'high' }],
        });
      },
    });
    expect(await registry.flaws({ tiny: ['1.0.0'] })).toEqual([
      { name: 'tiny', title: 'Bad', severity: 'high', url: 'https://a.example/1' },
    ]);
    expect(sent[0]!.body).toEqual({ tiny: ['1.0.0'] });
    expect(registry.serves('https://packages.example/tiny.tgz')).toBe(false);
  });
  it('never takes a refusal for « no flaw »', async () => {
    const registry = publicPackageRegistry({
      fetch: async () => new Response('', { status: 503 }),
    });
    await expect(registry.flaws({ tiny: ['1.0.0'] })).rejects.toThrow('503');
    await expect(registry.latest('@a/tiny')).rejects.toThrow('503');
  });
});
