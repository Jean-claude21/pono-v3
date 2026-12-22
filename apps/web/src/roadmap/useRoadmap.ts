import { useEffect, useState } from 'react';
import type { RoadmapResponse } from '@pono/contracts';

export type RoadmapRead = RoadmapResponse | 'loading' | 'failed';

/** Read once, after the page shows: reading the repository never slows the page (spec 016). */
export function useRoadmap(slug: string, on: boolean): RoadmapRead {
  const [read, setRead] = useState<RoadmapRead>('loading');
  useEffect(() => {
    if (!on) return;
    let live = true;
    setRead('loading');
    fetch(`/v1/projects/${slug}/roadmap`, { credentials: 'same-origin' })
      .then(async (r) => (r.ok ? ((await r.json()) as RoadmapResponse) : ('failed' as const)))
      .catch(() => 'failed' as const)
      .then((value) => {
        if (live) setRead(value);
      });
    return () => {
      live = false;
    };
  }, [slug, on]);
  return read;
}
