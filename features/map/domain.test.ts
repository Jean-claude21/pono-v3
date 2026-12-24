import { describe, expect, it } from 'vitest';
import { mapOf, type Facts } from './domain.ts';

const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const NONE: Facts = {
  agents: [],
  repository: null,
  checks: false,
  sites: [],
  databases: [],
  domain: null,
  tools: [],
  services: [],
  loops: [],
  goal: null,
};
const site = (stage: 'staging' | 'production', since = day(10)) => ({
  stage,
  kind: 'box',
  name: 'Box',
  account: 'Studio',
  address: `https://${stage}.example`,
  problem: null,
  since,
});
const tool = (category: Facts['tools'][number]['category'], more = {}) => ({
  category,
  kind: `k-${category}`,
  name: `The ${category}`,
  account: 'Studio',
  page: null,
  problem: null,
  chosenAt: day(5),
  ...more,
});
const at = (facts: Partial<Facts>, key: string) =>
  mapOf({ ...NONE, ...facts }).stages.find((s) => s.key === key)!.blocks;
const seen = (facts: Partial<Facts>, key: string) =>
  at(facts, key).map((b) => `${b.name?.en ?? b.role} ${b.state}`);
const phrase = { fr: 'Quand…', en: 'When…' };

describe('what a project is made of (044)', () => {
  it('draws nothing that no fact says (M1)', () => {
    expect(mapOf(NONE).stages.map((s) => [s.key, s.blocks.length])).toEqual([
      ['build', 0],
      ['test', 0],
      ['online', 0],
      ['watch', 0],
    ]);
    const databases = [
      { stage: 'staging' as const, owner: 'pono' as const, account: null, page: null },
    ];
    expect(at({ databases }, 'test')).toMatchObject([
      { role: 'database', atPono: true, name: null },
    ]);
    expect(at({ databases }, 'online')).toEqual([]);
  });

  it('puts a tool with two keys only where its key serves (047)', () => {
    const paid = (modes: ('test' | 'live')[]) => ({ tools: [tool('payment', { modes })] });
    expect(at(paid(['test']), 'test')).toHaveLength(1);
    expect(at(paid(['test']), 'online')).toEqual([]);
    expect(at(paid(['test', 'live']), 'online')).toHaveLength(1);
  });

  it('puts what serves where it serves (M1)', () => {
    const facts = {
      agents: [{ agent: 'one', name: 'One' }],
      repository: { kind: 'forge', name: 'ana/shop', url: 'https://code.example/ana/shop' },
      checks: true,
      sites: [site('staging'), site('production')],
      domain: { name: 'shop.example', inService: true },
      tools: [tool('hosting'), tool('email'), tool('errors'), tool('audience')],
    };
    expect(seen(facts, 'build')).toEqual(['One used', 'ana/shop used', 'checks used']);
    expect(seen(facts, 'test')).toEqual(['staging.example used', 'The email used']);
    expect(seen(facts, 'online')).toEqual([
      'production.example used',
      'shop.example used',
      'The email used',
    ]);
    expect(seen(facts, 'watch')).toEqual(['Pono used', 'The errors used', 'The audience used']);
  });

  it('shows a kind of tool and a service it never heard of (M2)', () => {
    const facts = {
      sites: [site('production')],
      tools: [tool('search' as 'email')],
      services: [
        { scope: 'production' as const, host: 'api.pay.example', updatedAt: day(4) },
        { scope: 'production' as const, host: 'api.pay.example', updatedAt: day(20) },
        { scope: 'development' as const, host: 'api.maps.example', updatedAt: day(4) },
      ],
    };
    // Two keys of one service are one block; it serves already with the first.
    expect(seen(facts, 'online')).toEqual([
      'production.example used',
      'The search used',
      'api.pay.example used',
    ]);
    expect(seen(facts, 'test')).toEqual(['api.maps.example next']);
  });

  it('says what waits for the next release, until it is out (M3)', () => {
    const tools = [tool('audience', { chosenAt: day(12) })];
    expect(seen({ tools, sites: [site('production')] }, 'watch')).toContain('The audience next');
    expect(seen({ tools, sites: [site('production', day(13))] }, 'watch')).toContain(
      'The audience used',
    );
    expect(seen({ tools: [tool('hosting')] }, 'test')).toEqual(['The hosting next']);
    expect(at({ domain: { name: 'a.example', inService: false } }, 'online')).toMatchObject([
      { state: 'next', url: '?tab=publish' },
    ]);
  });

  it('shows a problem on the block that has it (M4)', () => {
    const facts = {
      sites: [{ ...site('production'), problem: 'tool_key_refused' }],
      tools: [tool('errors', { problem: 'tool_key_refused' })],
      loops: [{ id: 'l1', measure: 'audience:visitors', phrase, paused: false }],
    };
    expect(seen(facts, 'online')).toEqual(['production.example problem']);
    expect(seen(facts, 'watch')).toEqual(['Pono used', 'The errors problem', 'When… problem']);
  });

  it('says whose figures a loop and the goal read (M5)', () => {
    const facts = {
      tools: [tool('audience')],
      loops: [
        { id: 'l1', measure: 'audience:visitors', phrase, paused: true },
        { id: 'l2', measure: 'pono:faults', phrase, paused: false },
      ],
      goal: { id: 'g1', measure: 'app:sign_ups', phrase },
    };
    expect(at(facts, 'watch').slice(1)).toMatchObject([
      { role: 'goal', state: 'used', reads: { en: 'your application' }, url: '?tab=publish#goals' },
      { role: 'loop', state: 'paused', reads: { en: 'The audience' } },
      { role: 'loop', state: 'used', reads: { en: 'Pono' }, url: '?tab=publish#loops' },
    ]);
  });
});
