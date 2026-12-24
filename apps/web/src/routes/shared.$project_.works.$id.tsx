import { createFileRoute, notFound } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { BRANDS, Icon } from '@pono/design';
import type { HelpThreadResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';
import { FeedLine, linesOf } from '@/works/Feed.tsx';
import {
  dateTime,
  duration,
  WORK_FAILURE,
  WORK_STATE_LABEL,
  workStateClass,
} from '@/works/labels.ts';

const loadThread = createServerFn({ method: 'GET' })
  .validator((at: { project: string; id: string }) => at)
  .handler(async ({ data }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/shared/${encodeURIComponent(data.project)}/works/${encodeURIComponent(data.id)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`help thread: ${response.status}`);
    return (await response.json()) as HelpThreadResponse;
  });

export const Route = createFileRoute('/shared/$project_/works/$id')({
  beforeLoad: ({ context, params }) => ({
    viewer: requireMember(context.viewer, `/shared/${params.project}/works/${params.id}`),
  }),
  loader: async ({ params }) => {
    const read = await loadThread({ data: params });
    if (!read) throw notFound();
    return read;
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.project.name ?? m.works_title()} · ${m.meta_title()}` }],
  }),
  component: HelpThread,
});

/** What an agent did, as the operator reads it: why it stopped, never a button to act (spec 040). */
function HelpThread() {
  const { viewer } = Route.useRouteContext();
  const { project, work, items, captures } = Route.useLoaderData();
  const lines = linesOf(items);
  const errors = items
    .flatMap(({ item }) => (item.kind === 'stderr' ? [item.text] : []))
    .join('\n')
    .trim();
  const brand = BRANDS[work.agent]!;
  return (
    <Shell
      title={work.request.split('\n')[0] ?? m.works_title()}
      current="/projects"
      viewer={viewer}
      crumb={{ label: project.name, href: `/shared/${project.id}?tab=works` }}
      state={
        <span className={workStateClass(work.state)}>
          <i aria-hidden="true" />
          {WORK_STATE_LABEL[work.state]()}
        </span>
      }
    >
      <div className="g-main">
        <section className="box" aria-labelledby="help-feed">
          <header className="box-h">
            <h2 id="help-feed">{m.work_feed()}</h2>
          </header>
          <div className="box-b">
            {lines.length ? (
              <ol className="work-feed">
                {lines.map((line) => (
                  <FeedLine
                    key={line.key}
                    line={line}
                    workId={work.id}
                    ready={new Set(captures)}
                    works={`/v1/shared/${project.id}/works`}
                  />
                ))}
              </ol>
            ) : (
              <p className="st-note">{m.work_feed_empty()}</p>
            )}
          </div>
        </section>
        <div className="stack">
          <section className="box first-ph" aria-labelledby="help-state">
            <header className="box-h">
              <h2 id="help-state">{m.work_about()}</h2>
              <span className="sp" />
              <span className="works-agent">
                <Icon name={brand.icon} />
                {brand.name}
              </span>
            </header>
            <div className="box-b stack">
              <p className="st-note">
                {m.work_started_at({ date: dateTime(work.createdAt) })} ·{' '}
                {m.work_duration({ duration: duration(work.createdAt, work.endedAt) })}
              </p>
              {work.failure ? (
                <p className="err">
                  <Icon name="i-alert" />
                  <span>
                    {(WORK_FAILURE[work.failure] ?? WORK_FAILURE.agent_error!)()}{' '}
                    <span className="mono">{work.failure}</span>
                  </span>
                </p>
              ) : null}
              <p className="work-request">{work.request}</p>
              <p className="st-note">{m.helping_cleaned()}</p>
            </div>
          </section>
          {errors ? (
            <section className="box" aria-labelledby="help-errors">
              <header className="box-h">
                <h2 id="help-errors">{m.helping_errors()}</h2>
              </header>
              <pre className="box-b help-e" tabIndex={0} aria-labelledby="help-errors">
                {errors}
              </pre>
            </section>
          ) : null}
        </div>
      </div>
    </Shell>
  );
}
