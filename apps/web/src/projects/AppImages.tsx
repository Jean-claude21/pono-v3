import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@pono/design';
import type { ShotsResponse, SpecListResponse, WorkDetailResponse } from '@pono/contracts';
import { ProjectShot, type LatestShot } from '@/inbox/ProjectShot.tsx';
import * as m from '@/paraglide/messages.js';
import { Fold } from '@/shell/Fold.tsx';
import { usePreview } from '@/specs/usePreview.ts';
import { isLive } from '@/works/labels.ts';
import { Shots } from '@/works/Shots.tsx';
import { shotsOf } from '@/works/useWork.ts';

/** The project's latest image, when the work followed has none of its own; undefined while read. */
function useLatestShot(slug: string): LatestShot | null | undefined {
  const [shot, setShot] = useState<LatestShot | null>();
  useEffect(() => {
    let alive = true;
    fetch('/v1/me/shots', { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<ShotsResponse>) : null))
      .catch(() => null)
      .then((read) => {
        if (alive) setShot(read?.shots.find((s) => s.slug === slug) ?? null);
      });
    return () => {
      alive = false;
    };
  }, [slug]);
  return shot;
}

/** The application in images, and the way to touch it (038b; under « Application » since 071). */
export function AppImages({
  project,
  shown,
  detail,
  test,
}: Readonly<{
  project: { slug: string; name: string };
  /** The spec whose application is worth seeing, and its work. */
  shown: SpecListResponse['specs'][number] | null;
  detail: WorkDetailResponse | null;
  /** Where the test release answers. */
  test: string | null;
}>) {
  const latest = useLatestShot(project.slug);
  const preview = usePreview(project.slug);
  const live = detail ? isLive(detail.work.state) : false;
  const shots = useMemo(() => shotsOf(detail), [detail]);
  const canPreview = shown && (live || shown.gate === 'review');
  return (
    <section className="box" aria-labelledby="app-h">
      <header className="box-h">
        <h2 id="app-h">{m.overview_app()}</h2>
        <span className="sp" />
        {test ? (
          <a className="btn ghost" href={test} target="_blank" rel="noreferrer">
            <Icon name="i-eye" />
            {m.release_open_test()}
          </a>
        ) : null}
        {canPreview ? (
          <button
            type="button"
            className="btn ghost"
            disabled={preview.busy}
            onClick={() => void preview.open(shown.id)}
          >
            <Icon name="i-eye" />
            {m.now_preview()}
          </button>
        ) : null}
        <Fold id="app.images" title={m.overview_app()} />
      </header>
      <div className="box-b stack app-big">
        {preview.problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{preview.problem}</span>
          </p>
        ) : null}
        {!shots.length && latest === undefined ? null : shots.length || !latest ? (
          <Shots
            workId={detail?.work.id ?? null}
            shots={shots}
            empty={live ? m.now_no_capture_live() : m.overview_no_image()}
          />
        ) : (
          <ProjectShot shot={latest} name={project.name} />
        )}
      </div>
    </section>
  );
}
