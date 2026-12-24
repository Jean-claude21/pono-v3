import { useCallback, useEffect, useRef, useState } from 'react';
import { MEASURE_PERIODS, type GoalsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import type { Releases } from '@/releases/useReleases.ts';
import { figure } from './figures.ts';
import { Goals } from './Goals.tsx';
import { Loops } from './Loops.tsx';
import { Measures } from './Measures.tsx';

export const FIGURES = 'figures';

/** Once online: what to reach, what to watch, and the figures both read (spec 054). */
export function ImprovePane({
  slug,
  on,
  view,
  onView,
  releases,
}: Readonly<{
  slug: string;
  /** Somebody looks at it now: the figures are read only then. */
  on: boolean;
  view: string | undefined;
  onView: (view: string | undefined) => void;
  releases: Releases;
}>) {
  const { read, signals, failed } = releases;
  const back = useRef<HTMLButtonElement>(null);
  const detail = view === FIGURES;
  const opened = useRef(false);
  useEffect(() => {
    if (detail && opened.current) back.current?.focus();
  }, [detail]);
  const [goals, setGoals] = useState<GoalsResponse | null>(null);
  const [lost, setLost] = useState(false);
  const live = signals?.live ?? false;
  const load = useCallback(async () => {
    const response = await fetch(`/v1/projects/${slug}/goals`, {
      credentials: 'same-origin',
    }).catch(() => null);
    setLost(!response?.ok);
    if (response?.ok) setGoals((await response.json()) as GoalsResponse);
  }, [slug]);
  useEffect(() => {
    if (on && live) void load();
  }, [on, live, load, signals]);

  if (read && (!read.hosting || (signals && !signals.live))) return <Offline slug={slug} />;
  if (!signals)
    return (
      <p className="box pg-empty" role="status">
        {failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  if (detail)
    return (
      <>
        <button ref={back} type="button" className="lnk imp-back" onClick={() => onView(undefined)}>
          {m.improve_back()}
        </button>
        <Measures slug={slug} watching={on} moved={signals} />
      </>
    );
  return (
    <div className="g-main">
      <div className="stack">
        <Goals slug={slug} read={goals} failed={lost} load={load} />
      </div>
      <div className="stack">
        <Loops slug={slug} watching={on} moved={signals} />
        <Figures
          read={goals}
          onDetail={() => {
            opened.current = true;
            onView(FIGURES);
          }}
        />
      </div>
    </div>
  );
}

function Offline({ slug }: Readonly<{ slug: string }>) {
  return (
    <section className="box" aria-labelledby="improve-h">
      <header className="box-h">
        <h2 id="improve-h">{m.improve_offline_title()}</h2>
      </header>
      <div className="box-b stack">
        <p className="msg">{m.improve_offline()}</p>
        <div className="acts">
          <a className="btn pri" href={`/projects/${slug}?tab=publish`}>
            {m.goals_go_live()}
          </a>
        </div>
      </div>
    </section>
  );
}

const SOURCE = {
  app: m.measures_group_app,
  audience: m.measures_group_audience,
  pono: m.measures_group_pono,
} as const;

/** The figures in one glance; the tables, the pages read and one more figure are in the detail. */
function Figures({
  read,
  onDetail,
}: Readonly<{ read: GoalsResponse | null; onDetail: () => void }>) {
  const lang = getLocale();
  const days = MEASURE_PERIODS[0];
  return (
    <section id="measures" className="box" aria-labelledby="figures-h">
      <header className="box-h">
        <h2 id="figures-h">{m.improve_figures()}</h2>
        <span className="sp" />
        <button type="button" className="btn ghost" onClick={onDetail}>
          {m.improve_detail()}
        </button>
      </header>
      {read?.measures.length ? (
        <ul className="ll">
          {read.measures.map((measure) => {
            const now = measure.days.find((d) => d.days === days)?.now ?? null;
            return (
              <li key={measure.id}>
                <div>
                  <b>{measure.name[lang]}</b>
                  <small>
                    {m.improve_over({ source: SOURCE[measure.source](), count: String(days) })}
                  </small>
                </div>
                {now === null ? (
                  <span className="none">{m.measures_unknown()}</span>
                ) : (
                  <b className="num">{figure(now, measure, lang)}</b>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="box-b">
          <p className="st-note">{read ? m.improve_no_figure() : m.tools_loading()}</p>
        </div>
      )}
    </section>
  );
}
