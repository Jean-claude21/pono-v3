import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { MEASURE_PERIODS, type GoalsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { Fold } from '@/shell/Fold.tsx';
import type { Releases } from '@/releases/useReleases.ts';
import { figure } from './figures.ts';
import { Goals } from './Goals.tsx';
import { Loops } from './Loops.tsx';
import { Measures } from './Measures.tsx';

export const FIGURES = 'figures';

export interface GoalsRead {
  read: GoalsResponse | null;
  lost: boolean;
  load: () => Promise<void>;
}

/** The goals and the figures of an application online, read while somebody looks at them. */
export function useGoals(slug: string, on: boolean, { signals }: Releases): GoalsRead {
  const [read, setRead] = useState<GoalsResponse | null>(null);
  const [lost, setLost] = useState(false);
  const live = signals?.live ?? false;
  const load = useCallback(async () => {
    const response = await fetch(`/v1/projects/${slug}/goals`, {
      credentials: 'same-origin',
    }).catch(() => null);
    setLost(!response?.ok);
    if (response?.ok) setRead((await response.json()) as GoalsResponse);
  }, [slug]);
  useEffect(() => {
    if (on && live) void load();
  }, [on, live, load, signals]);
  return { read, lost, load };
}

/** Once online: what to reach and what to watch (spec 054). */
export function GoalWork({
  slug,
  on,
  goals,
  releases,
}: Readonly<{ slug: string; on: boolean; goals: GoalsRead; releases: Releases }>) {
  const { read, signals, failed } = releases;
  if (read && (!read.hosting || (signals && !signals.live))) return <Offline slug={slug} />;
  if (!signals)
    return (
      <p className="box pg-empty" role="status">
        {failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  return (
    <>
      <Goals slug={slug} read={goals.read} failed={goals.lost} load={goals.load} />
      <Loops slug={slug} watching={on} moved={signals} />
    </>
  );
}

/** The figures in full: their tables, the pages read, one more figure. */
export function FiguresDetail({
  slug,
  on,
  releases,
  onBack,
}: Readonly<{ slug: string; on: boolean; releases: Releases; onBack: () => void }>) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);
  return (
    <>
      <button ref={back} type="button" className="lnk imp-back" onClick={onBack}>
        {m.improve_back()}
      </button>
      {releases.signals ? <Measures slug={slug} watching={on} moved={releases.signals} /> : null}
    </>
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
          <a className="btn pri" href={`/projects/${slug}?tab=app`}>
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
export function Figures({
  ref,
  read,
  onDetail,
}: Readonly<{
  ref: Ref<HTMLButtonElement>;
  read: GoalsResponse | null;
  onDetail: () => void;
}>) {
  const lang = getLocale();
  const days = MEASURE_PERIODS[0];
  return (
    <section id="measures" className="box" aria-labelledby="figures-h">
      <header className="box-h">
        <h2 id="figures-h">{m.improve_figures()}</h2>
        <span className="sp" />
        <button ref={ref} type="button" className="btn ghost" onClick={onDetail}>
          {m.improve_detail()}
        </button>
        <Fold id="goal.figures" title={m.improve_figures()} />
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
