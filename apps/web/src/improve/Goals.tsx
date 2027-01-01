import { useEffect, useRef, useState } from 'react';
import { Icon } from '@pono/design';
import type { GoalsResponse } from '@pono/contracts';
import { shortDate } from '@/board/labels.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { goalProblem } from '@/releases/labels.ts';
import { dateOf } from '@/releases/parts.tsx';
import { send } from '@/tools/useTools.ts';
import { TryNote, TryState } from './GoalLoop.tsx';
import { GoalForm, StopFields } from './GoalForm.tsx';

export type Goal = GoalsResponse['goals'][number];
type Act = (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<boolean>;

const OUTCOME: Record<
  NonNullable<Goal['outcome']>,
  { label: () => string; end: () => string; tone: string }
> = {
  reached: { label: m.goals_end_reached, end: m.goals_ended_reached, tone: 'state ok' },
  tries: { label: m.goals_end_tries, end: m.goals_ended_tries, tone: 'state idle' },
  date: { label: m.goals_end_date, end: m.goals_ended_date, tone: 'state idle' },
  stopped: { label: m.goals_end_stopped, end: m.goals_ended_stopped, tone: 'state idle' },
};

/** The figure to reach, one spec at a time, and what each gave (specs 043, 054). */
export function Goals({
  slug,
  read,
  failed,
  load,
}: Readonly<{
  slug: string;
  read: GoalsResponse | null;
  failed: boolean;
  load: () => Promise<void>;
}>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The goal the sentence starts from; a new sentence each time. */
  const [from, setFrom] = useState<{ goal: Goal; at: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const there = read !== null;
  useEffect(() => {
    if (there && window.location.hash === '#goals') box.current?.scrollIntoView();
  }, [there]);

  if (!read)
    return (
      <p className="box pg-empty" role="status">
        {failed ? m.error_network() : m.tools_loading()}
      </p>
    );

  const act: Act = async (method, path, body) => {
    setBusy(true);
    const refused = await send(method, `/v1/projects/${slug}/goals${path}`, body);
    setProblem(refused);
    await load();
    setBusy(false);
    return !refused;
  };

  // What runs, or what ended and is not seen, stands open; the rest is folded.
  const shown = read.goals.filter((g) => !g.outcome || g.unseen);
  const past = read.goals.filter((g) => g.outcome && !g.unseen);
  const running = shown.some((g) => !g.outcome);
  const view = (goal: Goal) => (
    <GoalView
      key={goal.id}
      slug={slug}
      goal={goal}
      read={read}
      busy={busy}
      act={act}
      again={running ? null : () => setFrom({ goal, at: (from?.at ?? 0) + 1 })}
    />
  );
  return (
    <div id="goals" ref={box} className="stack">
      {shown.map(view)}
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{goalProblem(problem)}</span>
        </p>
      ) : null}
      {running ? null : (
        <section className="box" aria-labelledby="goal-new-h">
          <header className="box-h">
            <h2 id="goal-new-h">{m.goals_write()}</h2>
          </header>
          <div className="box-b stack">
            {read.goals.length ? null : <p className="msg loop-i">{m.goals_intro()}</p>}
            <GoalForm
              key={from?.at ?? 0}
              slug={slug}
              read={read}
              from={from?.goal ?? null}
              onKept={async () => {
                setFrom(null);
                await load();
              }}
            />
          </div>
        </section>
      )}
      {past.length ? (
        <details className="goal-past">
          <summary>{m.goals_past({ count: String(past.length) })}</summary>
          <div className="stack">{past.map(view)}</div>
        </details>
      ) : null}
    </div>
  );
}

/** The figure is unknown because the application does not count it: said, with what comes next (076). */
function countText(goal: Goal, nextReadAt: string): string {
  const { counting, uncounted } = goal;
  if (counting?.online) return m.goals_count_online({ date: dateOf(nextReadAt) });
  if (counting?.state === 'on_staging') return m.goals_count_accepted();
  if (counting) return m.goals_counting({ number: counting.number });
  return m.goals_uncounted({ names: uncounted.map((name) => name[getLocale()]).join(', ') });
}

export function waitText(goal: Goal, nextReadAt: string): string {
  const last = goal.attempts.at(-1);
  switch (goal.waits) {
    case 'spec':
      return last?.spec?.state === 'in_progress' || last?.spec?.state === 'validated'
        ? m.goals_wait_building()
        : m.goals_wait_spec();
    case 'online':
      return m.goals_wait_online();
    case 'effect':
      return m.goals_wait_effect({ date: dateOf(goal.waitsUntil!) });
    case 'figure':
      return goal.uncounted.length ? countText(goal, nextReadAt) : m.goals_wait_figure();
    case 'early':
      return m.goals_wait_early({ date: dateOf(goal.waitsUntil!) });
    case 'failure':
      return m.goals_wait_failure();
    case 'cut':
      return m.goals_wait_cut();
    case 'choice':
      return m.goals_wait_choice();
    case 'undo':
      return m.goals_wait_undo();
    case 'few':
      return m.goals_wait_few();
    case 'fault':
      return m.goals_wait_fault();
    default:
      return m.goals_wait_next({ date: dateOf(nextReadAt) });
  }
}

function GoalView({
  slug,
  goal,
  read,
  busy,
  act,
  again,
}: Readonly<{
  slug: string;
  goal: Goal;
  read: GoalsResponse;
  busy: boolean;
  act: Act;
  /** Fills the sentence from this one; null while a goal runs. */
  again: (() => void) | null;
}>) {
  const lang = getLocale();
  const [asking, setAsking] = useState<'limits' | 'stop' | null>(null);
  const [tries, setTries] = useState(goal.tries);
  const [until, setUntil] = useState(goal.until);
  const about = `goal-${goal.id}`;
  const measure = read.measures.find((one) => one.id === goal.measure);
  const button = (label: string, onClick: () => void, className = 'btn ghost') => (
    <button
      type="button"
      className={className}
      disabled={busy}
      aria-describedby={about}
      onClick={onClick}
    >
      {label}
    </button>
  );
  const end = goal.outcome && OUTCOME[goal.outcome];
  const down = measure?.better === 'down';
  const title = { name: measure?.name[lang] ?? '', aim: goal.aim[lang], days: String(goal.days) };
  return (
    <section className="box" aria-labelledby={about}>
      <header className="box-h">
        <h2 id={about}>
          {!measure
            ? goal.phrase[lang]
            : down
              ? m.goals_title_down(title)
              : m.goals_title_up(title)}
        </h2>
        <span className="sp" />
        <span className={end ? end.tone : 'state ok'}>
          <i aria-hidden="true" />
          {end ? end.label() : m.goals_running()}
        </span>
      </header>
      <div className="box-b goal">
        <dl className="goal-n">
          {(
            [
              [m.goals_start(), goal.start[lang]],
              [end ? m.goals_at_end() : m.goals_now(), goal.now[lang]],
              [m.goals_aim(), goal.aim[lang]],
              ...(goal.level === 'signal'
                ? []
                : [
                    [
                      m.goals_tried(),
                      m.goals_tried_of({
                        done: String(goal.attempts.length),
                        most: String(goal.tries),
                      }),
                    ],
                  ]),
            ] as [string, string][]
          ).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="num">{value}</dd>
            </div>
          ))}
        </dl>
        <ol className="try">
          <li>
            <time dateTime={goal.createdAt}>{shortDate(goal.createdAt)}</time>
            <div>
              <b>{m.goals_set()}</b>
              <p>
                {goal.phrase[lang]}.
                {goal.writtenIn === 'assistant'
                  ? ` ${m.goals_from_chat()}`
                  : goal.writtenIn === 'pono'
                    ? ` ${m.goals_from_pono()}`
                    : null}
              </p>
            </div>
            <span className="num">{goal.start[lang]}</span>
          </li>
          {goal.attempts.map((one) => (
            <li key={one.number}>
              <time dateTime={one.at}>{shortDate(one.at)}</time>
              <div>
                <b>{m.goals_attempt({ number: String(one.number) })}</b>
                <p>
                  {one.spec ? (
                    <a className="lnk" href={`/projects/${slug}/specs/${one.spec.id}`}>
                      {one.spec.number} {one.title}
                    </a>
                  ) : (
                    one.title
                  )}
                  {'. '}
                  {one.measured
                    ? m.goals_went({ before: one.before[lang], after: one.after[lang] })
                    : !one.spec || one.spec.state === 'abandoned'
                      ? m.goals_dropped()
                      : end
                        ? m.goals_not_measured()
                        : m.goals_not_yet()}
                </p>
                <TryNote slug={slug} one={one} />
              </div>
              <span className="try-r">
                <span className="num">{one.measured ? one.after[lang] : '–'}</span>
                <TryState one={one} />
              </span>
            </li>
          ))}
          <li className={goal.outcome === 'reached' ? 'end' : undefined}>
            {end ? (
              <time dateTime={goal.endedAt!}>{shortDate(goal.endedAt!)}</time>
            ) : (
              <span aria-hidden="true" />
            )}
            <div>
              <b>{end ? end.end() : m.goals_next()}</b>
              {!end || goal.attempts.some((one) => one.measured) ? (
                <p>{end ? m.goals_no_proof() : waitText(goal, read.nextReadAt)}</p>
              ) : null}
            </div>
            <span aria-hidden="true" />
          </li>
        </ol>
        {asking === 'limits' ? (
          <form
            className="loop-f"
            aria-describedby={about}
            onSubmit={(event) => {
              event.preventDefault();
              void act('PUT', `/${goal.id}`, { tries, until }).then(
                (kept) => kept && setAsking(null),
              );
            }}
          >
            <StopFields
              tries={goal.level === 'signal' ? null : tries}
              until={until}
              onTries={setTries}
              onUntil={setUntil}
            />
            <div className="acts">
              <button type="submit" className="btn pri" disabled={busy || !until}>
                {m.loops_save()}
              </button>
              {button(m.loops_cancel(), () => setAsking(null))}
            </div>
          </form>
        ) : asking === 'stop' ? (
          <div className="acts">
            {button(m.goals_stop_sure(), () => void act('POST', `/${goal.id}/stop`), 'btn pri')}
            {button(m.goals_stop_keep(), () => setAsking(null))}
          </div>
        ) : (
          <div className="acts">
            {goal.waits === 'failure' ? (
              <a className="btn" href="/connections?tab=agents">
                {m.goals_link_agent()}
              </a>
            ) : null}
            {goal.waits === 'cut' ? (
              <a className="btn" href={`/projects/${slug}?tab=settings&view=figure`}>
                {m.goals_open_factory()}
              </a>
            ) : null}
            {goal.waits === 'figure' && goal.uncounted.length && !goal.counting
              ? button(m.goals_count(), () => void act('POST', `/${goal.id}/count`), 'btn pri')
              : null}
            {goal.waits === 'figure' && goal.counting && !goal.counting.online ? (
              goal.counting.state === 'on_staging' ? (
                <a className="btn" href={`/projects/${slug}?tab=app`}>
                  {m.goals_go_live()}
                </a>
              ) : (
                <a className="btn" href={`/projects/${slug}/specs/${goal.counting.id}`}>
                  {m.work_spec_link()}
                </a>
              )
            ) : null}
            {goal.waits === 'online' ? (
              <a className="btn" href={`/projects/${slug}?tab=app`}>
                {m.goals_go_live()}
              </a>
            ) : null}
            {end && again && measure
              ? button(
                  goal.outcome !== 'reached'
                    ? m.goals_retry()
                    : down
                      ? m.goals_lower()
                      : m.goals_higher(),
                  again,
                  'btn',
                )
              : null}
            {goal.unseen
              ? button(
                  end ? m.goals_file() : m.loops_seen(),
                  () => void act('POST', `/${goal.id}/seen`),
                )
              : null}
            {!end ? (
              <>
                {button(m.goals_limits(), () => setAsking('limits'))}
                {button(m.goals_stop(), () => setAsking('stop'))}
              </>
            ) : goal.unseen ? null : (
              button(m.loops_remove(), () => void act('DELETE', `/${goal.id}`))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
