import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon } from '@pono/design';
import type { RoadmapResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { asView, type View } from '@/roadmap/labels.ts';
import {
  BoardView,
  CalendarView,
  DecisionBanner,
  MilestonesView,
  PhasesView,
  Problems,
  StatusLine,
  TextView,
  ViewTabs,
} from '@/roadmap/Views.tsx';
import { Shell } from '@/shell/Shell.tsx';

const PLAN_PATH = '.pono/plan.yaml';

const loadRoadmap = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}/roadmap`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`roadmap: ${response.status}`);
    return (await response.json()) as RoadmapResponse;
  });

export const Route = createFileRoute('/projects/$slug_/roadmap')({
  validateSearch: (search: Record<string, unknown>): { view?: View } =>
    search.view === undefined ? {} : { view: asView(search.view) },
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const read = await loadRoadmap({ data: params.slug });
    if (!read) throw notFound();
    return read;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${m.roadmap_title()} · ${loaderData?.project.name ?? m.nav_projects()} · ${m.meta_title()}`,
      },
    ],
  }),
  component: RoadmapPage,
});

function RoadmapPage() {
  const { viewer } = Route.useRouteContext();
  const read = Route.useLoaderData();
  const { view = 'phases' } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const slug = read.project.slug;
  const map = read.roadmap;
  const setView = (next: View) =>
    void navigate({ search: next === 'phases' ? {} : { view: next }, replace: true });

  return (
    <Shell title={read.project.name} current="/projects" viewer={viewer}>
      <div className="thread">
        <div className="col rm-col">
          <div className="projects-head">
            <a className="btn ghost" href={`/projects/${slug}`}>
              <Icon name="i-back" />
              {read.project.name}
            </a>
          </div>
          <header className="rm-head">
            <h1>{m.roadmap_title()}</h1>
            {map ? <StatusLine map={map} /> : null}
          </header>

          {!read.readable ? (
            <p className="rm-empty">{m.roadmap_unreadable()}</p>
          ) : read.text === null ? (
            <p className="rm-empty">{m.roadmap_no_plan()}</p>
          ) : (
            <>
              {map ? <DecisionBanner slug={slug} map={map} /> : null}
              {!map ? <p className="rm-empty">{m.roadmap_broken()}</p> : null}
              <Problems problems={read.problems} />
              <div className="rm-bar">
                <ViewTabs view={map ? view : 'text'} onChange={setView} />
                <p className="rm-src">
                  {m.roadmap_source({ path: PLAN_PATH, ref: read.ref ?? 'staging' })}
                </p>
              </div>
              <div
                id="rm-view"
                role="tabpanel"
                aria-labelledby={`rm-tab-${map ? view : 'text'}`}
                className="rm-view"
              >
                {!map || view === 'text' ? (
                  <TextView text={read.text} />
                ) : view === 'board' ? (
                  <BoardView slug={slug} map={map} />
                ) : view === 'calendar' ? (
                  <CalendarView slug={slug} map={map} calendar={read.calendar} />
                ) : view === 'milestones' ? (
                  <MilestonesView map={map} />
                ) : (
                  <PhasesView slug={slug} map={map} />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
