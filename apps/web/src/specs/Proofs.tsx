import { useId, useState } from 'react';
import { mainProof, type CriterionProof } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { shownWith } from '@/specs/shownWith.ts';

const proofUrl = (workId: string, n: number) => `/v1/works/${workId}/proofs/${n}`;

/** What a capture of the verifier shows, in the person's language. */
export function proofLabel({ source }: CriterionProof): string {
  if (source.kind === 'journey') {
    const values = { name: source.name, step: String(source.step) };
    return source.failed ? m.proof_journey_failed(values) : m.proof_journey(values);
  }
  const page = source.path === '/' ? m.proof_home() : source.path;
  const device = source.device === 'phone' ? m.proof_phone() : m.proof_desktop();
  return [page, device, ...(source.before ? [m.proof_before()] : [])].join(' · ');
}

/** The captures a criterion's verdict rests on: small, then large on request (spec 038c). */
export function Proofs({
  workId,
  proofs,
  criterion,
  opened,
}: Readonly<{ workId: string; proofs: CriterionProof[]; criterion: number; opened: boolean }>) {
  const [open, setOpen] = useState(opened ? (mainProof(proofs)?.n ?? null) : null);
  const id = useId();
  const large = open === null ? [] : shownWith(proofs, open);
  if (!proofs.length) return <p className="prf-none">{m.proof_none()}</p>;
  return (
    <div className="prf">
      <ul className="prf-l" aria-label={m.proof_list({ n: String(criterion) })}>
        {proofs.map((proof) => (
          <li key={proof.n}>
            <button
              type="button"
              aria-expanded={large.includes(proof)}
              aria-controls={id}
              onClick={() => setOpen(large.includes(proof) ? null : proof.n)}
            >
              <img src={proofUrl(workId, proof.n)} alt="" loading="lazy" />
              <span>{proofLabel(proof)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div id={id} className="prf-big" hidden={!large.length}>
        {large.map((proof) => (
          <figure key={proof.n}>
            <a
              className="shot"
              href={proofUrl(workId, proof.n)}
              target="_blank"
              rel="noreferrer"
              title={m.work_capture_open()}
            >
              <img src={proofUrl(workId, proof.n)} alt={proofLabel(proof)} />
            </a>
            {large.length > 1 ? <figcaption>{proofLabel(proof)}</figcaption> : null}
          </figure>
        ))}
      </div>
    </div>
  );
}
