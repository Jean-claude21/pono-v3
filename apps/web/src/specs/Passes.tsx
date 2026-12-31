import type { PassPoint, SpecPass, SpecResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

const KIND: Record<PassPoint['kind'], { label: () => string; state: string }> = {
  criterion: { label: m.pass_kind_criterion, state: 'state bad' },
  unclear: { label: m.pass_kind_unclear, state: 'state wait' },
  finding: { label: m.pass_kind_finding, state: 'state bad' },
  tests: { label: m.pass_kind_tests, state: 'state bad' },
};
const ENDED: Record<SpecPass['ended'], () => string> = {
  correct: m.pass_ended_correct,
  done: m.pass_ended_done,
  stalled: m.pass_ended_stalled,
  limit: m.pass_ended_limit,
};
const left = (pass: SpecPass) => {
  const count = String(pass.points.length);
  if (!pass.points.length) return m.pass_left_none();
  return pass.points.length > 1 ? m.pass_left_many({ count }) : m.pass_left_one();
};
type WithPasses = Partial<Pick<SpecResponse, 'passes'>>;

/** Why the loop stopped before everything passed, beside the person's word (spec 070). */
export function LoopNote({ spec }: Readonly<{ spec: WithPasses }>) {
  const last = spec.passes?.at(-1);
  if (!last || (last.ended !== 'stalled' && last.ended !== 'limit')) return null;
  return <p className="st-note">{ENDED[last.ended]()}</p>;
}

/** Each pass of the quality loop: what was left, then what Pono did about it (spec 070). */
export function Passes({ spec }: Readonly<{ spec: WithPasses }>) {
  const passes = spec.passes ?? [];
  // One pass that found nothing says no more than the checks themselves.
  if (!passes.length || (passes.length === 1 && passes[0]!.ended === 'done')) return null;
  return (
    <section className="stack chk-s" aria-labelledby="spec-passes">
      <h2 id="spec-passes" className="sub-h">
        {m.pass_title()}
      </h2>
      <p className="st-note">{m.pass_intro()}</p>
      <ol className="passes" aria-live="polite">
        {passes.map((pass) => (
          <li key={pass.n}>
            <p>
              <b>{m.pass_n({ n: String(pass.n) })}</b> <span>· {left(pass)}</span>
              <small>{ENDED[pass.ended]()}</small>
            </p>
            {pass.points.length ? (
              <ul className="chk">
                {pass.points.map((point, i) => (
                  <li key={i}>
                    <span className={KIND[point.kind].state}>
                      <i aria-hidden="true" />
                      {KIND[point.kind].label()}
                    </span>
                    <span className="chk-t">{point.text}</span>
                    {point.why ? <span className="chk-why">{point.why}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
