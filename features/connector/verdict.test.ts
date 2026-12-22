import { describe, expect, it } from 'vitest';
import { doubtProofs, proofText, specLine, verdictText } from './domain.ts';

describe('what the assistant reads of a review (018: C7)', () => {
  const spec = {
    number: '004',
    title: 'Menu',
    state: 'to_review',
    gate: 'review',
    prNumber: 4,
    prUrl: 'https://code.test/pr/4',
    failure: null,
  };

  it('says the verdict as an opinion, criterion by criterion', () => {
    const line = specLine({
      ...spec,
      verdict: {
        state: 'done',
        items: [
          { criterion: 1, verdict: 'pass', reason: 'Prices show.' },
          { criterion: 2, verdict: 'fail', reason: 'Overflows on a phone.' },
        ],
      },
    });
    expect(line).toContain('separate verifier (an opinion, the person decides)');
    expect(line).toContain('criterion 2 fail (Overflows on a phone.)');
    expect(verdictText({ state: 'running', items: [] })).toMatch(/looking at the captures/);
  });

  it('shows the capture of what does not pass, the failed criteria first (038c: C9)', () => {
    const page = (n: number, before: boolean) => ({
      n,
      source: { kind: 'page' as const, path: '/', device: 'phone' as const, before },
    });
    const journey = {
      n: 5,
      source: { kind: 'journey' as const, name: 'Order', step: 2, failed: true },
    };
    const verdict = {
      state: 'done' as const,
      workId: 'w',
      items: [
        { criterion: 1, verdict: 'pass', reason: '', proofs: [page(9, false)] },
        { criterion: 2, verdict: 'unclear', reason: '', proofs: [journey] },
        { criterion: 3, verdict: 'fail', reason: '', proofs: [page(1, true), page(2, false)] },
        { criterion: 4, verdict: 'fail', reason: '', proofs: [] },
        { criterion: 5, verdict: 'fail', reason: '' },
      ],
    };
    const shown = doubtProofs(verdict, ['fail', 'unclear'], 3);
    expect(shown.map((d) => [d.criterion, d.proof.n])).toEqual([
      [3, 2],
      [2, 5],
    ]);
    expect(doubtProofs(verdict, ['fail', 'unclear'], 1)).toHaveLength(1);
    expect(doubtProofs({ ...verdict, workId: null }, ['fail'], 2)).toEqual([]);
    expect(doubtProofs({ ...verdict, state: 'running' }, ['fail'], 2)).toEqual([]);
    expect(proofText(page(1, true))).toBe('/ on phone, before this spec');
    expect(proofText(journey)).toBe('journey « Order », failed at step 2');
  });

  it('says a CI still red in words, not as a code', () => {
    expect(specLine({ ...spec, failure: 'ci_red' })).toContain('the CI is still red');
  });
});
