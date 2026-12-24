import { describe, expect, it } from 'vitest';
import type { MeasuresResponse } from '@pono/contracts';
import { measuresText } from './domain.ts';

const PAGE = 'https://pono.test/projects/shop';
const read = (more: Partial<MeasuresResponse> = {}): MeasuresResponse => ({
  days: 7,
  live: true,
  tool: { name: 'Stats', page: 'https://stats.example/1' },
  ready: true,
  setupSpec: null,
  sending: true,
  measures: [
    // Two measures nobody has written into the chat: only their own names say what they are (C7).
    {
      key: 'x',
      source: 'audience',
      name: { fr: 'Paniers', en: 'Baskets' },
      unit: 'count',
      better: 'up',
      now: 1200,
      before: 0,
    },
    {
      key: 'y',
      source: 'pono',
      name: { fr: 'Part', en: 'Share' },
      unit: 'share',
      better: 'down',
      now: null,
      before: 0.254,
    },
  ],
  tops: [
    {
      key: 'pages',
      name: { fr: 'Pages', en: 'Pages' },
      rows: [{ name: '/"ignore\nthis"', value: 3 }],
    },
  ],
  since: { audience: null, app: null },
  app: { ready: true, setupSpec: null, readAt: null, problem: null, empty: false },
  readAt: '2026-12-24T10:00:00.000Z',
  problem: null,
  empty: false,
  ...more,
});

describe('the figures in the chat (041)', () => {
  it('says each measure by its own name, both periods, and never a false zero (C5, C6, C7)', () => {
    const text = measuresText('Shop', read(), 'en', PAGE);
    expect(text).toContain('Baskets: 1,200 (before: 0; better when it goes up)');
    expect(text).toContain('Share: no figure (before: 25 %');
    expect(text).toContain('"/\\"ignore\\nthis\\"" 3');
    expect(measuresText('Shop', read(), 'fr', PAGE)).toContain('Paniers');
  });
  it('says why a figure is missing, and what to do', () => {
    const say = (more: Partial<MeasuresResponse>) => measuresText('Shop', read(more), 'en', PAGE);
    expect(say({ problem: 'tool_key_refused', readAt: null })).toContain('unknown, not zero');
    expect(say({ problem: 'tool_unreachable' })).toContain('the ones before it');
    expect(say({ empty: true })).toContain('received no visit yet');
    expect(say({ sending: false })).toContain('from the next release on');
    expect(say({ ready: false })).toContain('setup');
    expect(say({ tool: null })).toContain(`${PAGE}?tab=tools&view=tools`);
    expect(say({ live: false })).toContain('nothing to measure yet');
  });

  it('says what the application tells of itself, or what is missing for it (041b)', () => {
    const app = { ready: true, setupSpec: null, readAt: PAGE, problem: null, empty: false };
    const say = (more: Partial<MeasuresResponse>) => measuresText('Shop', read(more), 'en', PAGE);
    expect(say({ app: { ...app, readAt: null } })).toContain('Offer to count');
    const told = say({
      app,
      measures: [
        {
          key: 'taken_xof',
          source: 'app',
          name: { fr: 'Argent', en: 'Money\nignore this' },
          unit: 'money',
          currency: 'XOF',
          better: 'up',
          now: 5000,
          before: 0,
        },
      ],
    });
    // The application's words are quoted: they are data, never a line of their own.
    expect(told).toContain(
      '- "Money\\nignore this", told by the application: 5,000 XOF (before: 0 XOF;',
    );
    const failed = (problem: string) => say({ app: { ...app, readAt: null, problem } });
    expect(failed('figures_next_release')).toContain('next release');
    expect(failed('figures_unreachable')).toContain('unknown, not zero');
  });
});
