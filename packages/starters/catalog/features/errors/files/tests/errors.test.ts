import { afterEach, describe, expect, it, vi } from 'vitest';
import { faultOf, mayTell, tell } from '@/platform/errors.ts';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('errors', () => {
  it('says the message, the first lines and the page, without parameters', () => {
    const fault = faultOf(new Error('No table'), 'https://a.test/orders/4?email=ana@a.test');
    expect(fault).toMatchObject({ message: 'No table', path: '/orders/4' });
    expect(fault!.stack.split('\n').length).toBeLessThanOrEqual(12);
    expect(faultOf('plain', '/')).toMatchObject({ message: 'plain', stack: '' });
    // Thrown on purpose: a redirect, a refusal.
    expect(faultOf(new Response(null, { status: 404 }), '/')).toBeNull();
    expect(faultOf({ isNotFound: true }, '/')).toBeNull();
  });

  it('tells the same fault once in ten minutes, and twenty at most', () => {
    const fault = (message: string) => ({ message, stack: '', path: '/limits' });
    expect(mayTell(fault('one'), 0)).toBe(true);
    expect(mayTell(fault('one'), 60_000)).toBe(false);
    expect(mayTell(fault('one'), 11 * 60_000)).toBe(true);
    for (let i = 0; i < 30; i += 1) mayTell(fault(`many ${i}`), 11 * 60_000);
    expect(mayTell(fault('too many'), 11 * 60_000)).toBe(false);
    expect(mayTell(fault('later'), 60 * 60_000)).toBe(true);
  });

  it('sends nothing without the address and the pass, and never throws', async () => {
    const sent = vi.fn(async () => {
      throw new Error('Pono does not answer');
    });
    vi.stubGlobal('fetch', sent);
    vi.stubEnv('PONO_SIGNALS_URL', '');
    await tell({ message: 'quiet', stack: '', path: '/' });
    expect(sent).not.toHaveBeenCalled();
    vi.stubEnv('PONO_SIGNALS_URL', 'https://pono.test/webhooks/signals/1');
    vi.stubEnv('PONO_SIGNALS_TOKEN', 'pass');
    await tell({ message: 'told', stack: '', path: '/' });
    expect(sent).toHaveBeenCalledTimes(1);
  });
});
