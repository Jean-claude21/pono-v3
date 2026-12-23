import { afterEach, describe, expect, it, vi } from 'vitest';
import { tell } from '@/platform/errors.ts';
import { framesOf, trackerOf } from '@/platform/tracker.ts';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const DSN = 'https://abc@errors.test/7';

describe('the person’s own error tracker', () => {
  it('reads the address the tracker gave', () => {
    expect(trackerOf(DSN)).toEqual({ url: 'https://errors.test/api/7/envelope/', key: 'abc' });
    expect(trackerOf('https://abc@a.test/errors/7')?.url).toBe(
      'https://a.test/errors/api/7/envelope/',
    );
    for (const bad of [undefined, '', 'nonsense', 'https://a.test/7'])
      expect(trackerOf(bad)).toBeNull();
  });

  it('reads the lines of a stack, from a server and from a browser', () => {
    const frames = framesOf(
      [
        'TypeError: No price',
        '    at price (/app/server/menu.mjs:4:2)',
        '    at async Promise.all (index 0)',
        '    at file:///app/node_modules/x/a.mjs:9:1',
        'total@https://shop.test/assets/a.js:1:20',
      ].join('\n'),
    );
    expect(frames.map((f) => [f.function, f.filename, f.lineno, f.in_app])).toEqual([
      ['total', 'https://shop.test/assets/a.js', 1, true],
      ['?', 'file:///app/node_modules/x/a.mjs', 9, false],
      ['price', '/app/server/menu.mjs', 4, true],
    ]);
  });

  it('sends to the tracker without e-mail addresses, whether Pono answers or not', async () => {
    const sent = vi.fn(async (url: string, _init: RequestInit) => {
      if (url.includes('pono.test')) throw new Error('Pono does not answer');
      return new Response('{}');
    });
    vi.stubGlobal('fetch', sent);
    vi.stubEnv('PONO_SIGNALS_URL', 'https://pono.test/webhooks/signals/1');
    vi.stubEnv('PONO_SIGNALS_TOKEN', 'pass');
    vi.stubEnv('ERRORS_DSN', DSN);
    await tell({ message: 'No order for ana@a.test', stack: 'RangeError: x', path: '/orders' });
    expect(sent).toHaveBeenCalledTimes(2);
    const [url, init] = sent.mock.calls.find(([to]) => to.includes('errors.test'))!;
    expect(url).toBe('https://errors.test/api/7/envelope/?sentry_key=abc&sentry_version=7');
    const event = JSON.parse(String(init.body).split('\n')[2]!);
    expect(event).toMatchObject({ transaction: '/orders', environment: 'production' });
    expect(event.exception.values[0]).toMatchObject({
      type: 'RangeError',
      value: 'No order for [e-mail]',
    });
  });

  it('sends nothing elsewhere without its address, and works without Pono’s', async () => {
    const sent = vi.fn(async (_url: string) => {
      throw new Error('nobody answers');
    });
    vi.stubGlobal('fetch', sent);
    vi.stubEnv('PONO_SIGNALS_URL', 'https://pono.test/webhooks/signals/1');
    vi.stubEnv('PONO_SIGNALS_TOKEN', 'pass');
    vi.stubEnv('ERRORS_DSN', '');
    await tell({ message: 'only Pono', stack: '', path: '/a' });
    expect(sent.mock.calls.map(([url]) => url)).toEqual(['https://pono.test/webhooks/signals/1']);
    vi.stubEnv('PONO_SIGNALS_URL', '');
    vi.stubEnv('ERRORS_DSN', DSN);
    await tell({ message: 'only the tracker', stack: '', path: '/b' });
    expect(sent).toHaveBeenCalledTimes(2);
  });
});
