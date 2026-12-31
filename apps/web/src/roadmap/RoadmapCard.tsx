import * as m from '@/paraglide/messages.js';
import { Fold } from '@/shell/Fold.tsx';
import { FrameFirst } from './FrameFirst.tsx';
import type { RoadmapRead } from './useRoadmap.ts';
import { PhaseStrip, StatusLine } from './Views.tsx';

/** The roadmap in the overview: where the project is, its phases, the way to the five views. */
export function RoadmapCard({ slug, read }: Readonly<{ slug: string; read: RoadmapRead }>) {
  const map = typeof read === 'object' ? read.roadmap : null;
  return (
    <section className="box" aria-labelledby="roadmap">
      <header className="box-h">
        <h2 id="roadmap">{m.roadmap_title()}</h2>
        <span className="sp" />
        <a className="btn ghost" href={`/projects/${slug}?tab=work&view=phases`}>
          {m.roadmap_open()}
        </a>
        <Fold id="goal.roadmap" title={m.roadmap_title()} />
      </header>
      <div className="box-b rm-card">
        {read === 'loading' ? (
          <p className="rm-note">{m.roadmap_loading()}</p>
        ) : read === 'failed' || !read.readable ? (
          <p className="rm-note">{m.roadmap_unreadable()}</p>
        ) : map ? (
          <>
            <StatusLine map={map} />
            {map.phases.length ? <PhaseStrip map={map} /> : <FrameFirst slug={slug} />}
          </>
        ) : (
          <p className="rm-note">{read.text === null ? m.roadmap_no_plan() : m.roadmap_broken()}</p>
        )}
      </div>
    </section>
  );
}
