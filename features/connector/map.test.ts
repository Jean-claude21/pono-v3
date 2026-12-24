import { describe, expect, it } from 'vitest';
import type { MapBlock, MapResponse } from '@pono/contracts';
import { mapText } from './domain.ts';

const block = (more: Partial<MapBlock>): MapBlock => ({
  id: 'x',
  role: 'site',
  category: null,
  kind: null,
  name: null,
  via: null,
  account: null,
  atPono: false,
  state: 'used',
  reads: null,
  url: null,
  ...more,
});
const phrase = { fr: 'Quand les visites baissent, me le dire', en: 'When visits fall, tell me' };

describe('the map in the chat (044: M7)', () => {
  const map: MapResponse = {
    stages: [
      { key: 'build', blocks: [] },
      { key: 'test', blocks: [block({ role: 'database', atPono: true })] },
      {
        key: 'online',
        blocks: [
          block({ name: { fr: 'Box', en: 'Box' }, account: 'Studio', url: 'https://shop.example' }),
        ],
      },
      {
        key: 'watch',
        blocks: [
          block({
            role: 'tool',
            category: 'audience',
            name: { fr: 'Stats', en: 'Stats' },
            state: 'next',
          }),
          block({ role: 'loop', name: phrase, state: 'problem', url: '?tab=publish#loops' }),
        ],
      },
    ],
  };

  it('says each place, what waits and what has a problem', () => {
    const text = mapText('Shop', map, 'en', 'https://pono.test/projects/shop');
    expect(text).toContain('Build:\n- nothing yet');
    expect(text).toContain("- database, on Pono's account");
    expect(text).toContain('- site "Box", account "Studio", https://shop.example');
    expect(text).toContain('- audience "Stats", serves from the next release on');
    expect(text).toContain('nobody gives its figures any more, has a problem');
    expect(text).toContain('https://pono.test/projects/shop?tab=tools&view=map');
    expect(mapText('Shop', map, 'fr', 'x')).toContain(phrase.fr);
  });
});
