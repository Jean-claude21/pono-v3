import { useEffect, useState } from 'react';
import type { RoadmapResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { PhaseStrip, StatusLine } from './Views.tsx';

/**
 * The roadmap on the project page (C5): where the project is, its phases, the way to the five views.
 * Read after the page shows, so reading the repository never slows the page. The decision waiting is
 * already in the specs card above: not repeated here.
 */
export function RoadmapCard({ slug }: Readonly<{ slug: string }>) {
  const [read, setRead] = useState<RoadmapResponse | null | 'failed'>(null);
  useEffect(() => {
    let live = true;
    const load = async (): Promise<RoadmapResponse | 'failed'> => {
      const response = await fetch(`/v1/projects/${slug}/roadmap`, { credentials: 'same-origin' });
      return response.ok ? ((await response.json()) as RoadmapResponse) : 'failed';
    };
    load()
      .catch(() => 'failed' as const)
      .then((value) => {
        if (live) setRead(value);
      });
    return () => {
      live = false;
    };
  }, [slug]);

  const map = read && read !== 'failed' ? read.roadmap : null;
  return (
    <section className="box" aria-labelledby="roadmap">
      <header className="box-h">
        <h2 id="roadmap">{m.roadmap_title()}</h2>
        <span className="sp" />
        <a className="btn ghost" href={`/projects/${slug}/roadmap`}>
          {m.roadmap_open()}
        </a>
      </header>
      <div className="box-b rm-card">
        {read === null ? (
          <p className="rm-note">{m.roadmap_loading()}</p>
        ) : read === 'failed' || !read.readable ? (
          <p className="rm-note">{m.roadmap_unreadable()}</p>
        ) : map ? (
          <>
            <StatusLine map={map} />
            {map.phases.length ? <PhaseStrip map={map} /> : null}
          </>
        ) : (
          <p className="rm-note">{read.text === null ? m.roadmap_no_plan() : m.roadmap_broken()}</p>
        )}
      </div>
    </section>
  );
}
