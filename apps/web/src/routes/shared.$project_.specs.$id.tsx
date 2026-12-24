import { createFileRoute, notFound } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { SharedSpecResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';
import { Criteria, Score } from '@/specs/Criteria.tsx';
import { SPEC_STATE_LABEL, specStateClass } from '@/specs/labels.ts';

const loadSpec = createServerFn({ method: 'GET' })
  .validator((at: { project: string; id: string }) => at)
  .handler(async ({ data }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/shared/${encodeURIComponent(data.project)}/specs/${encodeURIComponent(data.id)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`shared spec: ${response.status}`);
    return (await response.json()) as SharedSpecResponse;
  });

export const Route = createFileRoute('/shared/$project_/specs/$id')({
  beforeLoad: ({ context, params }) => ({
    viewer: requireMember(context.viewer, `/shared/${params.project}/specs/${params.id}`),
  }),
  loader: async ({ params }) => {
    const read = await loadSpec({ data: params });
    if (!read) throw notFound();
    return read;
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.spec.title ?? m.specs_title()} · ${m.meta_title()}` }],
  }),
  component: SharedSpecPage,
});

/** A spec as a member reads it: what was asked, what was checked, never a decision to take. */
function SharedSpecPage() {
  const { viewer } = Route.useRouteContext();
  const { project, spec } = Route.useLoaderData();
  return (
    <Shell
      title={`${spec.number} ${spec.title}`}
      current="/projects"
      viewer={viewer}
      crumb={{ label: project.name, href: `/shared/${project.id}` }}
      state={
        <span className={specStateClass(spec.state)}>
          <i aria-hidden="true" />
          {SPEC_STATE_LABEL[spec.state]()}
        </span>
      }
    >
      <div className="g-main">
        <section className="stack" aria-labelledby="shared-criteria">
          <h2 id="shared-criteria" className="sub-h">
            {m.spec_criteria()}
          </h2>
          <Score spec={spec} />
          {spec.criteria.length ? (
            <Criteria spec={spec} works={`/v1/shared/${project.id}/works`} />
          ) : (
            <p className="st-note">{m.spec_criteria_none()}</p>
          )}
        </section>
        <div className="stack">
          <section className="box" aria-labelledby="shared-request">
            <header className="box-h">
              <h2 id="shared-request">{m.spec_request()}</h2>
            </header>
            <div className="box-b stack">
              {spec.proposer ? (
                <p className="st-note">{m.shared_proposed_by({ login: spec.proposer })}</p>
              ) : null}
              <p className="work-request">{spec.request}</p>
              {spec.waitsForOwner ? <p className="st-note">{m.shared_waits()}</p> : null}
              {spec.tasks.length ? (
                <>
                  <h3 className="sub-h">{m.spec_tasks()}</h3>
                  <ol className="spec-criteria">
                    {spec.tasks.map((task, i) => (
                      <li key={i}>{task}</li>
                    ))}
                  </ol>
                </>
              ) : null}
            </div>
          </section>
          {spec.summary ? (
            <section className="box" aria-labelledby="shared-review">
              <header className="box-h">
                <h2 id="shared-review">{m.review_title()}</h2>
              </header>
              <div className="box-b msg">
                <p>{spec.summary}</p>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </Shell>
  );
}
