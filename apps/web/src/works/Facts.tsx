import { Icon } from '@pono/design';
import type { WorkResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

type Pushed = Extract<NonNullable<WorkResponse['delivery']>, { state: 'pushed' }>;

/** What Pono checked itself before pushing (spec 010), never the agent's word. */
export function Facts({ delivery }: { delivery: Pushed }) {
  const facts = delivery.facts;
  if (!facts) return null;
  return (
    <ul className="facts" aria-label={m.work_facts()}>
      <li>
        <Icon name="i-check" />
        {m.work_facts_counts({
          commits: String(delivery.commits),
          files: String(facts.files),
          insertions: String(facts.insertions),
          deletions: String(facts.deletions),
        })}
      </li>
      <li>
        <Icon name="i-check" />
        {m.work_facts_checks()}
      </li>
      {facts.tasks ? (
        <li className={facts.tasks.done === facts.tasks.total ? undefined : 'is-off'}>
          <Icon name={facts.tasks.done === facts.tasks.total ? 'i-check' : 'i-minus'} />
          {m.work_facts_tasks({
            done: String(facts.tasks.done),
            total: String(facts.tasks.total),
          })}
        </li>
      ) : null}
      <li className={facts.preview ? undefined : 'is-off'}>
        <Icon name={facts.preview ? 'i-check' : 'i-minus'} />
        {facts.preview
          ? m.work_facts_preview({ status: String(facts.preview) })
          : m.work_facts_no_preview()}
      </li>
    </ul>
  );
}
