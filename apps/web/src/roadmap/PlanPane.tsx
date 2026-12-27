import * as m from '@/paraglide/messages.js';
import { FrameFirst } from './FrameFirst.tsx';
import { asView, type View } from './labels.ts';
import type { RoadmapRead } from './useRoadmap.ts';
import {
  CalendarView,
  DecisionBanner,
  MilestonesView,
  PhasesView,
  Problems,
  StatusLine,
  TextView,
  ViewTabs,
} from './Views.tsx';

const PLAN_PATH = '.pono/plan.yaml';

/** The roadmap in its five views (spec 016), as a tab of the project (spec 038b). */
export function PlanPane({
  slug,
  read,
  view: asked,
  onView,
}: Readonly<{
  slug: string;
  read: RoadmapRead;
  view: string | undefined;
  onView: (view: View) => void;
}>) {
  if (read === 'loading') return <p className="rm-note">{m.roadmap_loading()}</p>;
  if (read === 'failed' || !read.readable)
    return <p className="rm-empty">{m.roadmap_unreadable()}</p>;
  if (read.text === null) return <p className="rm-empty">{m.roadmap_no_plan()}</p>;
  const map = read.roadmap;
  // The plan's board is the project's (spec 053).
  const shown = asView(asked);
  const view = map ? (shown === 'board' ? 'phases' : shown) : 'text';
  return (
    <>
      <div className="rm-bar">
        <ViewTabs view={view} onChange={onView} />
        {map ? <StatusLine map={map} /> : null}
        <p className="rm-src">
          {m.roadmap_source({ path: PLAN_PATH, ref: read.ref ?? 'staging' })}
        </p>
      </div>
      {map ? <DecisionBanner slug={slug} map={map} /> : null}
      {!map ? <p className="rm-empty">{m.roadmap_broken()}</p> : null}
      {map && !map.phases.length ? <FrameFirst slug={slug} /> : null}
      <Problems problems={read.problems} />
      <div id="rm-view" role="tabpanel" aria-labelledby={`rm-tab-${view}`} className="rm-view">
        {!map || view === 'text' ? (
          <TextView text={read.text} />
        ) : view === 'calendar' ? (
          <CalendarView slug={slug} map={map} calendar={read.calendar} />
        ) : view === 'milestones' ? (
          <MilestonesView map={map} />
        ) : (
          <PhasesView home={`/projects/${slug}`} map={map} />
        )}
      </div>
    </>
  );
}
