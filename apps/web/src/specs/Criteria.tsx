import type { SpecResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { Proofs } from '@/specs/Proofs.tsx';
import { StepLines } from '@/specs/Steps.tsx';

export const VERDICT_CLASS = {
  pass: 'state ok',
  fail: 'state bad',
  unclear: 'state wait',
} as const;
export const VERDICT_LABEL = {
  pass: m.verdict_pass,
  fail: m.verdict_fail,
  unclear: m.verdict_unclear,
} as const;
type Judged = NonNullable<SpecResponse['verdict']>['items'][number];

/** The verifier's last answer, when it could be read. */
export const judgedOf = (spec: Pick<SpecResponse, 'verdict'>): Judged[] =>
  spec.verdict?.state === 'done' ? spec.verdict.items : [];

type Scored = Pick<SpecResponse, 'verdict'> & { steps?: SpecResponse['steps'] };

/** What the separate verifier said, at a glance: one mark per criterion (specs 018, 038b). */
export function Score({ spec }: Readonly<{ spec: Scored }>) {
  return (
    <>
      <Verdict spec={spec} />
      <StepLines spec={spec} />
    </>
  );
}

function Verdict({ spec }: Readonly<{ spec: Pick<SpecResponse, 'verdict'> }>) {
  if (!spec.verdict) return null;
  if (spec.verdict.state === 'running') return <p className="st-note">{m.verdict_running()}</p>;
  if (spec.verdict.state === 'unreadable')
    return <p className="st-note">{m.verdict_unreadable()}</p>;
  const items = judgedOf(spec);
  const count = (v: Judged['verdict']) => items.filter((item) => item.verdict === v).length;
  return (
    <p className="score">
      <span className="score-m" aria-hidden="true">
        {items.map((item) => (
          <i key={item.criterion} className={`v-${item.verdict}`} />
        ))}
      </span>
      <span>
        {m.verdict_score({ pass: String(count('pass')), total: String(items.length) })}
        {count('fail') ? <b> · {m.verdict_failed({ count: String(count('fail')) })}</b> : null}
      </span>
    </p>
  );
}

/** Each criterion, with the verifier's verdict, its reason and the captures it rests on. */
export function Criteria({
  spec,
  works = '/v1/works',
}: Readonly<{
  spec: Pick<SpecResponse, 'criteria' | 'verdict'>;
  /** Where the captures are read: a member has their own door (spec 039). */
  works?: string;
}>) {
  const byCriterion = new Map(judgedOf(spec).map((item) => [item.criterion, item]));
  return (
    <ol className="chk">
      {spec.criteria.map((criterion, i) => {
        const judged = byCriterion.get(i + 1);
        return (
          <li key={i} className={judged ? undefined : 'is-plain'}>
            {judged ? (
              <span className={VERDICT_CLASS[judged.verdict]}>
                <i aria-hidden="true" />
                {VERDICT_LABEL[judged.verdict]()}
              </span>
            ) : (
              <span className="num">{i + 1}</span>
            )}
            <span>{criterion}</span>
            {judged?.reason ? <span className="chk-why">{judged.reason}</span> : null}
            {judged?.proofs && spec.verdict?.workId ? (
              <Proofs
                key={spec.verdict.workId}
                at={`${works}/${spec.verdict.workId}/proofs`}
                proofs={judged.proofs}
                criterion={judged.criterion}
                opened={judged.verdict === 'fail'}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
