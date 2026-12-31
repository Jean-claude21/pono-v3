import * as m from '@/paraglide/messages.js';
import { runningGoal } from '@/improve/GoalLoop.tsx';
import { useGoals } from '@/improve/ImprovePane.tsx';
import type { Releases } from '@/releases/useReleases.ts';
import { goalTitle } from '@/improve/GoalHead.tsx';
import { FrameFirst } from './FrameFirst.tsx';
import { asView, type View } from './labels.ts';
import type { RoadmapRead } from './useRoadmap.ts';
import { Upkeep } from './Upkeep.tsx';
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

/** The roadmap in its four views (spec 016), inside « Work » (071). */
export function PlanPane({
  slug,
  read,
  view: asked,
  releases,
  onView,
}: Readonly<{
  slug: string;
  read: RoadmapRead;
  view: string | undefined;
  releases: Releases;
  onView: (view: View) => void;
}>) {
  const goals = useGoals(slug, true, releases).read;
  const goal = runningGoal(goals);
  const title = goals && goal ? goalTitle(goals, goal) : null;
  if (read === 'loading') return <p className="rm-note">{m.roadmap_loading()}</p>;
  if (read === 'failed' || !read.readable)
    return <p className="rm-empty">{m.roadmap_unreadable()}</p>;
  if (read.text === null) return <p className="rm-empty">{m.roadmap_no_plan()}</p>;
  const map = read.roadmap;
  const view = map ? asView(asked) : 'text';
  return (
    <>
      <div className="rm-bar">
        <ViewTabs view={view} onChange={onView} />
        {map ? <StatusLine map={map} /> : null}
        <p className="rm-src tech">
          {m.roadmap_source({ path: PLAN_PATH, ref: read.ref ?? 'staging' })}
        </p>
      </div>
      {title ? (
        <p className="msg">
          <a className="lnk" href={`/projects/${slug}?tab=goal`}>
            {m.roadmap_goal({ title })}
          </a>
        </p>
      ) : null}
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
          <>
            <PhasesView home={`/projects/${slug}`} map={map} />
            <Upkeep slug={slug} read={releases.signals} />
          </>
        )}
      </div>
    </>
  );
}
