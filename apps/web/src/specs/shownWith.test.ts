import { describe, expect, it } from 'vitest';
import { mainProof, type CriterionProof } from '@pono/contracts';
import { shownWith } from './shownWith.ts';

const page = (n: number, path: string, before: boolean): CriterionProof => ({
  n,
  source: { kind: 'page', path, device: 'phone', before },
});
const step: CriterionProof = {
  n: 9,
  source: { kind: 'journey', name: 'Sign up', step: 2, failed: true },
};

describe('the captures of a criterion (038c: C6)', () => {
  it('shows the page as it is now first, with the page before beside it', () => {
    const proofs = [page(1, '/', true), page(2, '/', false), page(4, '/menu', false), step];
    expect(mainProof(proofs)?.n).toBe(2);
    expect(shownWith(proofs, 2).map((p) => p.n)).toEqual([1, 2]);
    expect(shownWith(proofs, 1).map((p) => p.n)).toEqual([1, 2]);
    expect(shownWith(proofs, 4).map((p) => p.n)).toEqual([4]);
    expect(shownWith(proofs, 9)).toEqual([step]);
    expect(shownWith(proofs, 7)).toEqual([]);
    expect(mainProof([page(1, '/', true)])?.n).toBe(1);
    expect(mainProof([])).toBeUndefined();
  });
});
