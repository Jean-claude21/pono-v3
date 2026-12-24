import { afterEach, describe, expect, it, vi } from 'vitest';
import { cameFrom, countVisits, visitsTo, visitTo, type Visit } from '../src/platform/visits.ts';

const visit: Visit = {
  path: '/menu',
  from: 'https://search.example/',
  host: 'cafe.example',
  language: 'fr',
  screen: '390x844',
  timezone: 'Europe/Paris',
  agent: 'Browser/1',
};

describe('the visits of the live site', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says nothing without an address, or with a broken one', () => {
    for (const raw of [
      undefined,
      '',
      'umami',
      'other https://a.example x',
      'umami http://a.example x',
    ])
      expect(visitsTo(raw)).toBeNull();
    expect(visitsTo('umami https://a.example/api/send w1')).toMatchObject({
      kind: 'umami',
      id: 'w1',
    });
  });

  it('gives each tool what it expects, and asks for no cookie', () => {
    const umami = visitTo(visitsTo('umami https://a.example/api/send w1')!, visit);
    expect(umami).toMatchObject({ type: 'event', payload: { website: 'w1', url: '/menu' } });
    const posthog = visitTo(visitsTo('posthog https://b.example/e/ key pono-cafe')!, visit);
    expect(posthog).toMatchObject({
      api_key: 'key',
      distinct_id: '$posthog_cookieless',
      properties: { $cookieless_mode: true, pono_site: 'pono-cafe', $pathname: '/menu' },
    });
  });

  it('keeps only the name of the site a visitor comes from', () => {
    expect(cameFrom('https://search.example/q?word=secret', 'cafe.example')).toBe(
      'https://search.example/',
    );
    for (const own of ['', 'https://cafe.example/menu', 'about:blank'])
      expect(cameFrom(own, 'cafe.example')).toBe('');
  });

  it('tells each page once, without its parameters, and nothing to who refuses', async () => {
    const calls: { url: string; body?: string }[] = [];
    const page = { pathname: '/', host: 'cafe.example' };
    const stub = (more: object = {}) => {
      vi.stubGlobal('window', {});
      vi.stubGlobal('location', page);
      vi.stubGlobal('document', { referrer: '' });
      vi.stubGlobal('screen', { width: 1, height: 2 });
      vi.stubGlobal('navigator', { language: 'fr', userAgent: 'Browser/1', ...more });
      vi.stubGlobal('fetch', async (url: string, init?: { body: string }) => {
        calls.push({ url, ...(init ? { body: init.body } : {}) });
        return url === '/api/visits'
          ? Response.json(visitsTo('umami https://a.example/api/send w1'))
          : new Response('{}');
      });
    };
    let moved = () => undefined as void;
    const router = { subscribe: (_: 'onResolved', then: () => void) => void (moved = then) };

    for (const no of [{ globalPrivacyControl: true }, { doNotTrack: '1' }, { webdriver: true }]) {
      stub(no);
      countVisits(router);
    }
    expect(calls).toEqual([]);

    stub();
    countVisits(router);
    moved();
    page.pathname = '/menu';
    moved();
    await vi.waitFor(() => expect(calls).toHaveLength(3));
    expect(calls.slice(1).map((c) => JSON.parse(c.body!).payload.url)).toEqual(['/', '/menu']);
  });
});
