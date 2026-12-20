import type { SpecResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

const VERDICT_CLASS = { pass: 'state ok', fail: 'state bad', unclear: 'state idle' } as const;
const VERDICT_LABEL = {
  pass: m.verdict_pass,
  fail: m.verdict_fail,
  unclear: m.verdict_unclear,
} as const;

/** What the separate verifier said, in one line above the criteria (spec 018). */
export function VerdictLine({
  verdict,
}: Readonly<{ verdict: NonNullable<SpecResponse['verdict']> }>) {
  if (verdict.state === 'running')
    return <p className="spec-verdict-line">{m.verdict_running()}</p>;
  if (verdict.state === 'unreadable')
    return <p className="spec-verdict-line">{m.verdict_unreadable()}</p>;
  const count = (v: 'pass' | 'fail' | 'unclear') =>
    String(verdict.items.filter((item) => item.verdict === v).length);
  return (
    <p className="spec-verdict-line">
      {m.verdict_done({ pass: count('pass'), fail: count('fail'), unclear: count('unclear') })}
    </p>
  );
}

/** The criteria of a spec, each with the verifier's verdict when there is one (spec 018). */
export function Criteria({ spec }: Readonly<{ spec: SpecResponse }>) {
  const verdict = spec.verdict;
  const byCriterion = new Map(
    verdict?.state === 'done' ? verdict.items.map((item) => [item.criterion, item]) : [],
  );
  return (
    <>
      {verdict ? <VerdictLine verdict={verdict} /> : null}
      <ul className="spec-criteria">
        {spec.criteria.map((criterion, i) => {
          const judged = byCriterion.get(i + 1);
          return (
            <li key={i}>
              {criterion}
              {judged ? (
                <span className="spec-verdict">
                  <span className={VERDICT_CLASS[judged.verdict]}>
                    <i aria-hidden="true" />
                    {VERDICT_LABEL[judged.verdict]()}
                  </span>
                  {judged.reason ? <span>{judged.reason}</span> : null}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
