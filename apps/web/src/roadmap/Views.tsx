import { useState, type KeyboardEvent } from 'react';
import { Icon } from '@pono/design';
import type { RoadmapEvent, RoadmapResponse, RoadmapSpec } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { GATE_NOTE, quotaNote } from '@/specs/labels.ts';
import {
  COLUMN_CLASS,
  COLUMN_LABEL,
  dayLabel,
  PHASE_CLASS,
  PHASE_LABEL,
  shortDay,
  statusParts,
  todayDay,
  VIEW_LABEL,
  VIEWS,
  type Column,
  type View,
} from './labels.ts';

type Map = NonNullable<RoadmapResponse['roadmap']>;

/** `home`: the project's own page, or the one shared with a member (spec 039). */
const hrefIn = (home: string, spec: RoadmapSpec) =>
  spec.pono ? `${home}/specs/${spec.pono.id}` : null;
const specHref = (slug: string, spec: RoadmapSpec) => hrefIn(`/projects/${slug}`, spec);

/** One cell per spec, coloured by where it stands: the phase read at a glance. */
export function Cells({ specs }: Readonly<{ specs: RoadmapSpec[] }>) {
  return (
    <span className="rm-cells" aria-hidden="true">
      {specs.map((s) => (
        <i key={s.id} className={`c-${s.column}`} />
      ))}
    </span>
  );
}

/** The phases side by side, the current one marked (page, project card). */
export function PhaseStrip({ map }: Readonly<{ map: Map }>) {
  return (
    <ol className="rm-strip">
      {map.phases.map((phase) => (
        <li key={phase.id} className={phase.status === 'current' ? 'now' : undefined}>
          <small>
            {m.roadmap_phase_n({ n: phase.number })} · {PHASE_LABEL[phase.status]()}
            {phase.milestone ? ` · ${shortDay(phase.milestone)}` : ''}
          </small>
          <strong>{phase.title}</strong>
          <Cells specs={phase.specs} />
        </li>
      ))}
    </ol>
  );
}

export function StatusLine({ map }: Readonly<{ map: Map }>) {
  const { head, rest } = statusParts(map);
  return (
    <p className="rm-where">
      <b>{head}</b>
      {rest.map((part) => (
        <span key={part}> · {part}</span>
      ))}
    </p>
  );
}

/** The spec waiting for the person's word, with the way to give it. */
export function DecisionBanner({ slug, map }: Readonly<{ slug: string; map: Map }>) {
  const spec = map.decision;
  const href = spec && specHref(slug, spec);
  if (!spec?.pono?.gate || !href) return null;
  return (
    <div className="rm-decide" role="status">
      <p>
        <b>
          <span className="num">{spec.pono.number}</span> {spec.pono.title}
        </b>{' '}
        {m.roadmap_decide_text({
          note: spec.pono.quota ? quotaNote(spec.pono.quota) : GATE_NOTE[spec.pono.gate](),
        })}
      </p>
      <a className="btn pri" href={href}>
        {m.roadmap_decide()}
      </a>
    </div>
  );
}

/** The five views as tabs; arrows move between them (WAI-ARIA tabs). */
export function ViewTabs({
  view,
  onChange,
}: Readonly<{ view: View; onChange: (view: View) => void }>) {
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = VIEWS[(VIEWS.indexOf(view) + step + VIEWS.length) % VIEWS.length]!;
    onChange(next);
    document.getElementById(`rm-tab-${next}`)?.focus();
  }
  return (
    <div className="seg rm-tabs" role="tablist" aria-label={m.roadmap_views()} onKeyDown={onKey}>
      {VIEWS.map((v) => (
        <button
          key={v}
          id={`rm-tab-${v}`}
          type="button"
          role="tab"
          aria-selected={v === view}
          aria-controls="rm-view"
          tabIndex={v === view ? 0 : -1}
          className={v === view ? 'on' : undefined}
          onClick={() => onChange(v)}
        >
          {VIEW_LABEL[v]()}
        </button>
      ))}
    </div>
  );
}

function SpecTag({ spec }: Readonly<{ spec: RoadmapSpec }>) {
  return (
    <span className={COLUMN_CLASS[spec.column]}>
      <i aria-hidden="true" />
      {COLUMN_LABEL[spec.column]()}
    </span>
  );
}

function SpecDates({ spec }: Readonly<{ spec: RoadmapSpec }>) {
  const parts = [
    spec.notBefore ? m.roadmap_not_before({ date: dayLabel(spec.notBefore) }) : null,
    spec.due ? m.roadmap_due({ date: dayLabel(spec.due) }) : null,
  ].filter(Boolean);
  return parts.length ? <span className="rm-dates">{parts.join(' · ')}</span> : null;
}

function SpecRow({ home, spec }: Readonly<{ home: string; spec: RoadmapSpec }>) {
  const href = hrefIn(home, spec);
  return (
    <li className={spec.column === 'abandoned' ? 'is-off' : undefined}>
      <span className="num rm-id">{spec.id}</span>
      <span className="rm-name">
        {href ? <a href={href}>{spec.name}</a> : spec.name}
        <SpecDates spec={spec} />
      </span>
      {spec.pono?.prUrl ? (
        <a className="rm-pr num" href={spec.pono.prUrl} target="_blank" rel="noreferrer">
          {m.roadmap_pr({ number: spec.pono.prNumber ?? '' })}
        </a>
      ) : (
        <span />
      )}
      <SpecTag spec={spec} />
    </li>
  );
}

export function PhasesView({ home, map }: Readonly<{ home: string; map: Map }>) {
  if (!map.phases.length && !map.outside.length)
    return <p className="rm-empty">{m.roadmap_no_phase()}</p>;
  return (
    <div className="rm-phases">
      {map.phases.length ? <PhaseStrip map={map} /> : null}
      {map.phases.map((phase, index) => (
        <article key={phase.id} className={`rm-phase${phase.status === 'current' ? ' now' : ''}`}>
          <div className="rm-phase-h">
            <h3>
              <span className="rm-pn">{m.roadmap_phase_n({ n: phase.number })} ·</span>{' '}
              {phase.title}
            </h3>
            <span className={PHASE_CLASS[phase.status]}>
              <i aria-hidden="true" />
              {PHASE_LABEL[phase.status]()}
            </span>
            <dl className="rm-meta">
              {phase.milestone ? (
                <div>
                  <dt>{m.roadmap_phase_milestone()}</dt>
                  <dd>{dayLabel(phase.milestone)}</dd>
                </div>
              ) : null}
              {phase.specs.length ? (
                <div>
                  <dt>{m.specs_title()}</dt>
                  <dd>
                    {m.roadmap_phase_specs({
                      done: phase.done,
                      total: phase.specs.filter((s) => s.column !== 'abandoned').length,
                    })}
                  </dd>
                </div>
              ) : null}
            </dl>
            {phase.exit ? (
              <div className="rm-exit">
                <h4>
                  {index === map.phases.length - 1 ? m.roadmap_exit_last() : m.roadmap_exit()}
                </h4>
                <p>{phase.exit}</p>
              </div>
            ) : null}
          </div>
          {phase.specs.length ? (
            <ul className="rm-list">
              {phase.specs.map((spec) => (
                <SpecRow key={spec.id} home={home} spec={spec} />
              ))}
            </ul>
          ) : (
            <p className="rm-later">{m.roadmap_no_specs()}</p>
          )}
        </article>
      ))}
      {map.outside.length ? (
        <article className="rm-phase">
          <div className="rm-phase-h">
            <h3>{m.roadmap_outside()}</h3>
          </div>
          <ul className="rm-list">
            {map.outside.map((spec) => (
              <SpecRow key={spec.id} home={home} spec={spec} />
            ))}
          </ul>
        </article>
      ) : null}
    </div>
  );
}

const LANES: Column[] = ['todo', 'doing', 'decide', 'done'];

export function BoardView({ slug, map }: Readonly<{ slug: string; map: Map }>) {
  const all = [...map.phases.flatMap((p) => p.specs), ...map.outside];
  const abandoned = all.filter((s) => s.column === 'abandoned').length;
  return (
    <>
      <div className="rm-board">
        {LANES.map((lane) => {
          const specs = all.filter((s) => s.column === lane);
          return (
            <section key={lane} className={`rm-lane l-${lane}`} aria-labelledby={`lane-${lane}`}>
              <h4 id={`lane-${lane}`}>
                {COLUMN_LABEL[lane]()} <span className="num">{specs.length}</span>
              </h4>
              {specs.length ? null : <p className="rm-lane-empty">{m.roadmap_lane_empty()}</p>}
              {specs.map((spec) => {
                const href = specHref(slug, spec);
                return (
                  <div key={spec.id} className="rm-ticket">
                    <span className="rm-tid num">
                      {spec.id} ·{' '}
                      {spec.phase
                        ? m.roadmap_ticket_phase({ n: spec.phase })
                        : m.roadmap_ticket_outside()}
                    </span>
                    <span className="rm-tname">
                      {href ? <a href={href}>{spec.name}</a> : spec.name}
                    </span>
                    <SpecDates spec={spec} />
                    {spec.pono?.prUrl ? (
                      <a
                        className="rm-pr num"
                        href={spec.pono.prUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {m.roadmap_pr({ number: spec.pono.prNumber ?? '' })}
                      </a>
                    ) : null}
                    {lane === 'decide' && href ? (
                      <a className="btn pri rm-go" href={href}>
                        {m.roadmap_decide()}
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
      {abandoned ? (
        <p className="rm-note">{m.roadmap_abandoned_count({ count: abandoned })}</p>
      ) : null}
    </>
  );
}

const EVENT_TEXT: Record<RoadmapEvent['kind'], (v: { title: string }) => string> = {
  milestone: m.roadmap_ev_milestone,
  due: m.roadmap_ev_due,
  not_before: m.roadmap_ev_not_before,
  staging: m.roadmap_ev_staging,
};

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const addMonths = (first: string, n: number) => {
  const d = new Date(`${first}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};

export function CalendarView({
  slug,
  map,
  calendar,
}: Readonly<{ slug: string; map: Map; calendar: RoadmapResponse['calendar'] }>) {
  const today = todayDay();
  const [first, setFirst] = useState(monthStart(today));
  const start = new Date(`${first}T00:00:00Z`);
  // Monday first; six weeks always, so the grid never jumps from month to month.
  const lead = (start.getUTCDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) =>
    new Date(start.getTime() + (i - lead) * 86_400_000).toISOString().slice(0, 10),
  );
  const byDay = new Map<string, RoadmapEvent[]>();
  for (const event of map.events) byDay.set(event.date, [...(byDay.get(event.date) ?? []), event]);
  const locale = getLocale();
  const title = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(start);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const month = first.slice(0, 7);
  const inMonth = map.events.filter((e) => e.date.startsWith(month));
  return (
    <div className="rm-cal-wrap">
      {map.events.some((e) => e.kind !== 'staging') ? null : (
        <p className="rm-empty">{m.roadmap_no_dates()}</p>
      )}
      <div className="rm-cal-head">
        <h3>{title}</h3>
        <div className="rm-cal-nav">
          <button
            type="button"
            className="btn"
            aria-label={m.roadmap_cal_prev()}
            title={m.roadmap_cal_prev()}
            onClick={() => setFirst(addMonths(first, -1))}
          >
            <Icon name="i-back" />
          </button>
          <button type="button" className="btn" onClick={() => setFirst(monthStart(today))}>
            {m.roadmap_cal_today()}
          </button>
          <button
            type="button"
            className="btn"
            aria-label={m.roadmap_cal_next()}
            title={m.roadmap_cal_next()}
            onClick={() => setFirst(addMonths(first, 1))}
          >
            <Icon name="i-arrow" />
          </button>
        </div>
      </div>
      <div className="rm-cal" role="grid" aria-label={title}>
        {days.slice(0, 7).map((d) => (
          <div key={`h-${d}`} className="dn" role="columnheader">
            {weekday.format(new Date(`${d}T00:00:00Z`))}
          </div>
        ))}
        {days.map((d) => {
          const events = byDay.get(d) ?? [];
          const cls = [d === today ? 'today' : '', d.startsWith(month) ? '' : 'out']
            .filter(Boolean)
            .join(' ');
          return (
            <div key={d} className={cls || undefined} role="gridcell">
              <span className="d num">{Number(d.slice(8))}</span>
              {events.map((e) => (
                <EventChip key={`${e.kind}-${e.spec ?? e.phase}`} slug={slug} map={map} event={e} />
              ))}
            </div>
          );
        })}
      </div>
      <ul className="rm-agenda">
        {inMonth.length ? null : <li className="rm-empty">{m.roadmap_cal_empty()}</li>}
        {inMonth.map((e) => (
          <li key={`${e.date}-${e.kind}-${e.spec ?? e.phase}`}>
            <span className="num">{shortDay(e.date)}</span>
            <EventChip slug={slug} map={map} event={e} />
          </li>
        ))}
      </ul>
      <CalendarAddress slug={slug} calendar={calendar} />
    </div>
  );
}

function EventChip({
  slug,
  map,
  event,
}: Readonly<{ slug: string; map: Map; event: RoadmapEvent }>) {
  const text = EVENT_TEXT[event.kind]({ title: event.title });
  const spec = event.spec
    ? [...map.phases.flatMap((p) => p.specs), ...map.outside].find(
        (s) => s.id === event.spec || s.pono?.number === event.spec,
      )
    : undefined;
  const href = spec ? specHref(slug, spec) : null;
  return href ? (
    <a className={`rm-ev k-${event.kind}`} href={href} title={text}>
      {text}
    </a>
  ) : (
    <span className={`rm-ev k-${event.kind}`} title={text}>
      {text}
    </span>
  );
}

/** The address for the person's agenda: made on demand, shown once (only its hash is kept). */
function CalendarAddress({
  slug,
  calendar,
}: Readonly<{ slug: string; calendar: RoadmapResponse['calendar'] }>) {
  const [made, setMade] = useState<{ url: string; createdAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const createdAt = made?.createdAt ?? calendar?.createdAt ?? null;

  async function make() {
    setBusy(true);
    setFailed(false);
    setCopied(false);
    const response = await fetch(`/v1/projects/${slug}/calendar`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ locale: getLocale() }),
    }).catch(() => null);
    setBusy(false);
    if (!response?.ok) return setFailed(true);
    setMade((await response.json()) as { url: string; createdAt: string });
  }
  async function copy() {
    if (!made) return;
    await navigator.clipboard?.writeText(made.url).catch(() => undefined);
    setCopied(true);
  }

  return (
    <div className="rm-ical">
      <p>{m.roadmap_ical_text()}</p>
      {made ? (
        <>
          <code className="num">{made.url}</code>
          <p className="rm-note">{m.roadmap_ical_once()}</p>
          <div className="acts">
            <button type="button" className="btn pri" onClick={copy}>
              {copied ? m.roadmap_ical_copied() : m.roadmap_ical_copy()}
            </button>
            <a className="btn" href={made.url.replace(/^https?:/, 'webcal:')}>
              {m.roadmap_ical_open()}
            </a>
          </div>
        </>
      ) : (
        <>
          {createdAt ? (
            <p className="rm-note">
              {m.roadmap_ical_made({ date: dayLabel(createdAt.slice(0, 10)) })}
            </p>
          ) : null}
          <div className="acts">
            <button type="button" className="btn" onClick={make} disabled={busy}>
              {createdAt ? m.roadmap_ical_new() : m.roadmap_ical_make()}
            </button>
          </div>
        </>
      )}
      {failed ? (
        <p className="err" role="alert">
          {m.roadmap_ical_failed()}
        </p>
      ) : null}
    </div>
  );
}

export function MilestonesView({ map }: Readonly<{ map: Map }>) {
  const dated = map.phases.filter((p) => p.milestone);
  if (!dated.length) return <p className="rm-empty">{m.roadmap_ms_empty()}</p>;
  const today = todayDay();
  const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
  const first = Math.min(ms(today), ...map.events.map((e) => ms(e.date)));
  const last = Math.max(ms(today), ...dated.map((p) => ms(p.milestone!)));
  // A margin on each side, so the first and last labels stay inside.
  const pad = Math.max((last - first) * 0.06, 7 * 86_400_000);
  const t0 = first - pad;
  const t1 = last + pad;
  const x = (t: number) => ((t - t0) / (t1 - t0)) * 100;
  let from = first;
  const spans = dated.map((phase) => {
    const end = ms(phase.milestone!);
    const span = {
      phase,
      left: x(Math.min(from, end)),
      width: Math.max(x(end) - x(Math.min(from, end)), 1.5),
    };
    from = end;
    return span;
  });
  const months: number[] = [];
  const cursor = new Date(t0);
  cursor.setUTCDate(1);
  cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  while (cursor.getTime() < t1) {
    months.push(cursor.getTime());
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  const monthName = new Intl.DateTimeFormat(getLocale(), { month: 'short', timeZone: 'UTC' });
  return (
    <div className="rm-ms">
      <div className="rm-tl" role="img" aria-label={m.roadmap_ms_timeline()}>
        {months.map((t) => (
          <span key={t} className="tick" style={{ left: `${x(t)}%` }}>
            <span>{monthName.format(new Date(t))}</span>
          </span>
        ))}
        {spans.map(({ phase, left, width }, i) => (
          <div
            key={phase.id}
            className={`span s-${phase.status}`}
            style={{ left: `${left}%`, width: `${width}%`, top: `${34 + (i % 3) * 30}px` }}
          >
            {m.roadmap_phase_n({ n: phase.number })} · {phase.title}
          </div>
        ))}
        <div className="now" style={{ left: `${x(ms(today))}%` }}>
          <span>{m.roadmap_today_on({ date: shortDay(today) })}</span>
        </div>
      </div>
      <ol className="rm-ms-list">
        {dated.map((phase) => (
          <li key={phase.id}>
            <span className="rm-date">{dayLabel(phase.milestone!)}</span>
            <div>
              <strong>
                {m.roadmap_phase_n({ n: phase.number })} · {phase.title}
              </strong>
              {phase.exit ? <p>{phase.exit}</p> : null}
            </div>
            <span className={PHASE_CLASS[phase.status]}>
              <i aria-hidden="true" />
              {PHASE_LABEL[phase.status]()}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function TextView({ text }: Readonly<{ text: string | null }>) {
  return text === null ? (
    <p className="rm-empty">{m.roadmap_text_missing()}</p>
  ) : (
    <pre className="rm-yaml num">{text}</pre>
  );
}

export function Problems({ problems }: Readonly<{ problems: string[] }>) {
  if (!problems.length) return null;
  return (
    <section className="rm-problems" aria-labelledby="rm-problems">
      <h3 id="rm-problems">
        <Icon name="i-alert" />
        {m.roadmap_problems()}
      </h3>
      <ul>
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </section>
  );
}
