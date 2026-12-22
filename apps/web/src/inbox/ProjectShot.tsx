import type { ShotsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { captureUrl } from '@/works/Shots.tsx';

export type LatestShot = ShotsResponse['shots'][number];

/** The latest image of a project's application; said plainly when there is none yet. */
export function ProjectShot({
  shot,
  name,
}: Readonly<{ shot: LatestShot | undefined; name: string }>) {
  return shot ? (
    <span className="shot">
      <img
        src={captureUrl(shot.workId, shot.key)}
        alt={m.project_shot_alt({ project: name })}
        loading="lazy"
      />
    </span>
  ) : (
    <span className="shot no">{m.project_shot_none()}</span>
  );
}
