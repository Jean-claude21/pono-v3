import type { SpecResponse, SpecStep } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

export const CHECK_NAME: Record<string, () => string> = {
  tests: m.check_tests,
  look: m.check_look,
  safety: m.check_safety,
  second: m.check_second,
  load: m.check_load,
};
const nameOf = (step: SpecStep) => CHECK_NAME[step.id]?.() ?? step.id;
type WithSteps = Partial<Pick<SpecResponse, 'steps'>>;

/** The problems someone can use now: they put the change before the « yes » (spec 050). */
export const seriousOf = (spec: WithSteps) =>
  (spec.steps ?? []).flatMap((s) => s.findings.filter((f) => f.severity === 'high'));

/** What a check ended with, in a few words. */
function outcome({ state, findings }: SpecStep): string {
  const serious = findings.filter((f) => f.severity === 'high').length;
  const count = String(serious || findings.length);
  if (state === 'running') return m.check_running();
  if (serious) return serious > 1 ? m.check_serious_many({ count }) : m.check_serious_one();
  if (state === 'missed') return m.check_missed();
  if (state === 'unreadable') return m.check_unreadable();
  if (findings.length)
    return findings.length > 1 ? m.check_minor_many({ count }) : m.check_minor_one();
  return m.check_nothing();
}

/** One line per check, beside the score of the criteria. */
export function StepLines({ spec }: Readonly<{ spec: WithSteps }>) {
  return (spec.steps ?? []).map((step) => (
    <p key={step.id} className="st-note">
      {m.check_line({ name: nameOf(step), said: outcome(step) })}
    </p>
  ));
}

/** What each check found, the worst first, with the file to look at. */
export function StepResults({ spec }: Readonly<{ spec: WithSteps }>) {
  return (spec.steps ?? []).map((step) => (
    <section key={step.id} className="stack chk-s" aria-labelledby={`check-${step.id}`}>
      <h2 id={`check-${step.id}`} className="sub-h">
        {nameOf(step)}
      </h2>
      <p className="st-note" aria-live="polite">
        {outcome(step)} {step.audited ? null : m.check_not_audited()}
      </p>
      {step.findings.length ? (
        <ul className="chk">
          {step.findings.map((finding, i) => (
            <li key={i}>
              <span className={finding.severity === 'high' ? 'state bad' : 'state wait'}>
                <i aria-hidden="true" />
                {finding.severity === 'high' ? m.check_high() : m.check_low()}
              </span>
              <span className="chk-t">
                {finding.title}
                {finding.file ? <code>{finding.file}</code> : null}
              </span>
              {finding.why ? <span className="chk-why">{finding.why}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  ));
}
