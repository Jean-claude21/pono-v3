import type { CriterionProof } from '@pono/contracts';

/** The capture chosen, with the same page before the spec beside it when both were cited. */
export function shownWith(proofs: readonly CriterionProof[], n: number): CriterionProof[] {
  const chosen = proofs.find((p) => p.n === n);
  if (!chosen) return [];
  const { source } = chosen;
  if (source.kind !== 'page') return [chosen];
  return proofs
    .filter(
      (p) =>
        p.source.kind === 'page' &&
        p.source.path === source.path &&
        p.source.device === source.device,
    )
    .sort((a, b) => a.n - b.n);
}
