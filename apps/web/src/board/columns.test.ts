import { BOARD_LANES } from '@pono/contracts';
import { describe, expect, it } from 'vitest';
import { COLUMNS, placeOfCard } from './columns.ts';

const card = { waiting: null, start: null, measuring: false };
const waits = (kind: 'review' | 'validate' | 'stuck' | 'signal') => ({
  ...card,
  lane: 'you' as const,
  waiting: { kind, verdict: null, resumesAt: null, held: null, names: [] },
});

describe('the four columns (071, C6)', () => {
  it('keeps a yes apart from a choice', () => {
    expect(placeOfCard(waits('review'))).toEqual({ column: 'yes' });
    for (const kind of ['validate', 'stuck', 'signal'] as const)
      expect(placeOfCard(waits(kind))).toEqual({ column: 'decide' });
  });

  it('puts what comes under what is under way, and brings a failed start to the person', () => {
    const start = { at: null, after: null, cut: false, failure: null };
    expect(placeOfCard({ ...card, lane: 'todo', start })).toEqual({
      column: 'doing',
      under: 'next',
    });
    expect(placeOfCard({ ...card, lane: 'todo', start: { ...start, failure: 'x' } })).toEqual({
      column: 'decide',
    });
    expect(placeOfCard({ ...card, lane: 'doing' })).toEqual({ column: 'doing' });
  });

  it('tells what is measured from what is only delivered', () => {
    expect(placeOfCard({ ...card, lane: 'effect' })).toEqual({ column: 'measure' });
    expect(placeOfCard({ ...card, lane: 'done', measuring: true })).toEqual({ column: 'measure' });
    expect(placeOfCard({ ...card, lane: 'done' })).toEqual({ column: 'measure', under: 'kept' });
  });

  it('gives a column to every lane', () => {
    for (const lane of BOARD_LANES)
      expect(COLUMNS).toContain(placeOfCard({ ...card, lane }).column);
  });
});
