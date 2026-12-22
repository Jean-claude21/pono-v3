import { BRANDS, Icon } from '@pono/design';
import type { WorkListResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { dateTime, WORK_STATE_LABEL, workStateClass } from '@/works/labels.ts';

/** The recent works of the project. */
export function WorksList({
  slug,
  works,
}: Readonly<{ slug: string; works: WorkListResponse['works'] }>) {
  if (!works.length) return <p className="box pg-empty">{m.works_empty()}</p>;
  return (
    <ul className="projects works">
      {works.map((work) => (
        <li key={work.id}>
          <a href={`/projects/${slug}/works/${work.id}`}>
            <span className="projects-name">{work.request.split('\n')[0]}</span>
            <span className={workStateClass(work.state)}>
              <i aria-hidden="true" />
              {WORK_STATE_LABEL[work.state]()}
            </span>
            <span className="projects-idea">
              <Icon name={BRANDS[work.agent]!.icon} />
              {BRANDS[work.agent]!.name} · {dateTime(work.createdAt)}
              {work.branch ? (
                <>
                  {' · '}
                  <span className="mono">{work.branch}</span>
                </>
              ) : null}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
