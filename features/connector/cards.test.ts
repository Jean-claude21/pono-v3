import { describe, expect, it } from 'vitest';
import type { BoardCard, GoalsResponse, ProjectServersResponse } from '@pono/contracts';
import { boardData, boardText, goalData, requestsData, requestsText } from './cards.ts';

const BASE = 'https://pono.test';
const shop = { name: 'Shop', slug: 'shop' };

describe('all the projects, in the chat (058)', () => {
  const card = (n: number, lane: BoardCard['lane']) =>
    ({
      id: `${lane}${n}`,
      lane,
      project: shop,
      number: `00${n}`,
      title: `Spec ${n}`,
      path: `/projects/shop/specs/${n}`,
      waiting: lane === 'you' ? { kind: 'validate' } : null,
      step: null,
    }) as unknown as BoardCard;
  const cards = [
    ...[1, 2, 3, 4, 5].map((n) => card(n, 'you')),
    card(6, 'doing'),
    card(7, 'done'),
    card(8, 'done'),
  ];
  it('counts each lane and shows the first three that wait (C1)', () => {
    const data = boardData(cards, BASE);
    expect(data.lanes).toEqual([
      { lane: 'todo', count: 0 },
      { lane: 'doing', count: 1 },
      { lane: 'you', count: 5 },
      { lane: 'done', count: 2 },
      { lane: 'effect', count: 0 },
    ]);
    expect(data.waiting.map((w) => w.number)).toEqual(['001', '002', '003']);
    expect(data).toMatchObject({ more: 2, url: `${BASE}/?tab=board` });
  });
  it('says the same in words, and every one that waits (C8)', () => {
    const text = boardText(cards, BASE);
    expect(text).toContain('0 planned, 1 under way, 5 waiting for the person, 2 delivered');
    expect(text).toContain('005 « Spec 5 »: a plan to read and validate');
    expect(boardText([], '')).toContain('0 waiting for the person');
  });
});

describe('what the agent asks, in the chat (058)', () => {
  const read = (values: Record<string, unknown>, state = 'waiting') =>
    ({
      servers: [{ tool: 't', gestures: [{ name: 'create', title: 'Open an issue' }] }],
      asks: [
        {
          id: 'a1',
          server: 'Tickets',
          gesture: 'create',
          kind: 'write',
          arguments: values,
          reason: 'A broken link',
          state,
          askedAt: '2026-12-25T00:00:00Z',
        },
      ],
    }) as unknown as ProjectServersResponse;
  it('shows every value, whatever its shape (C2)', () => {
    const data = requestsData([{ project: shop, read: read({ title: 'A', labels: ['x'] }) }], BASE);
    expect(data.asks[0]).toMatchObject({ gesture: 'Open an issue', long: false });
    expect(data.asks[0]!.values).toEqual([
      { name: 'title', value: 'A' },
      { name: 'labels', value: '[\n "x"\n]' },
    ]);
  });
  it('offers no answer on what it cannot show whole (C3)', () => {
    const all = [{ project: shop, read: read({ body: 'x'.repeat(4000) }) }];
    expect(requestsData(all, BASE).asks[0]).toMatchObject({ long: true, values: [] });
    expect(requestsText(all, BASE)).toContain('answers in the console: https://pono.test/projects');
    expect(requestsText([{ project: shop, read: read({}, 'refused') }], BASE)).toBe(
      'The agent asks nothing now.',
    );
  });
});

describe('the goal, in the chat (058)', () => {
  const both = (value: string) => ({ fr: value, en: value });
  const read = (more: object, better = 'up') =>
    ({
      measures: [{ id: 'app:sign_ups', name: both('Sign-ups'), better }],
      nextReadAt: '2026-12-26T00:00:00Z',
      goals: [
        {
          measure: 'app:sign_ups',
          phrase: both('reach 6'),
          start: both('3'),
          now: both('6'),
          aim: both('6'),
          outcome: null,
          level: 'propose',
          tries: 3,
          waits: 'spec',
          waitsUntil: null,
          attempts: [{ spec: { state: 'proposed' } }],
          ...more,
        },
      ],
    }) as unknown as GoalsResponse;
  it('says where it stands: reached, under way, none (C4)', () => {
    const reached = goalData(shop, read({ outcome: 'reached', waits: null }), BASE).goal;
    expect(reached).toMatchObject({ outcome: 'reached', done: 1, tries: 3, down: false });
    expect(goalData(shop, read({}, 'down'), BASE).goal).toMatchObject({
      waits: 'spec',
      down: true,
    });
    const built = read({ attempts: [{ spec: { state: 'in_progress' } }] });
    expect(goalData(shop, built, BASE).goal!.waits).toBe('building');
    const followed = goalData(shop, read({ level: 'signal', waits: 'follow' }), BASE).goal;
    expect(followed).toMatchObject({ waits: 'next', tries: null });
    expect(goalData(shop, { ...read({}), goals: [] }, BASE).goal).toBeNull();
    // A figure no longer measured: the sentence of the person stands for its name.
    expect(goalData(shop, { ...read({}), measures: [] }, BASE).goal!.name).toEqual(both('reach 6'));
  });
});
