import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@pono/design';
import type { GoalsResponse, SignalsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { send } from '@/tools/useTools.ts';
import { GoalForm, StopFields } from './GoalForm.tsx';
import { goalProblem } from './labels.ts';
import { dateOf } from './parts.tsx';

type Goal = GoalsResponse['goals'][number];
type Act = (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<boolean>;

const OUTCOME: Record<NonNullable<Goal['outcome']>, { label: () => string; tone: string }> = {
  reached: { label: m.goals_end_reached, tone: 'state ok' },
  tries: { label: m.goals_end_tries, tone: 'state idle' },
  date: { label: m.goals_end_date, tone: 'state idle' },
  stopped: { label: m.goals_end_stopped, tone: 'state idle' },
};

/** The figure to reach, one spec at a time, and what each gave (spec 043). */
export function Goals({
  slug,
  watching,
  moved,
}: Readonly<{ slug: string; watching: boolean; moved: SignalsResponse }>) {
  const [read, setRead] = useState<GoalsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const box = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const base = `/v1/projects/${slug}/goals`;
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setRead((await response.json()) as GoalsResponse);
  }, [base]);
  useEffect(() => {
    if (watching) void load();
  }, [watching, load, moved]);
  const there = read !== null;
  useEffect(() => {
    if (there && window.location.hash === '#goals') box.current?.scrollIntoView();
  }, [there]);

  const act: Act = async (method, path, body) => {
    setBusy(true);
    const refused = await send(method, `${base}${path}`, body);
    setProblem(refused);
    await load();
    setBusy(false);
    return !refused;
  };
  function close() {
    setWriting(false);
    requestAnimationFrame(() => opener.current?.focus());
  }

  // What runs, or what ended and is not seen, stands open; the rest is folded.
  const shown = read?.goals.filter((g) => !g.outcome || g.unseen) ?? [];
  const past = read?.goals.filter((g) => g.outcome && !g.unseen) ?? [];
  const running = shown.some((g) => !g.outcome);
  const view = (goal: Goal) => (
    <GoalView
      key={goal.id}
      slug={slug}
      goal={goal}
      nextReadAt={read!.nextReadAt}
      busy={busy}
      act={act}
    />
  );
  return (
    <section id="goals" ref={box} className="box" aria-labelledby="goals-h">
      <header className="box-h">
        <h2 id="goals-h" ref={title} tabIndex={-1}>
          {m.goals_title()}
        </h2>
      </header>
      {read ? (
        <>
          {shown.map(view)}
          {running && !problem ? null : (
            <div className="box-b stack">
              {running ? null : writing ? (
                <GoalForm
                  slug={slug}
                  read={read}
                  onCancel={close}
                  onKept={async () => {
                    await load();
                    setWriting(false);
                    title.current?.focus();
                  }}
                />
              ) : (
                <>
                  {read.goals.length ? null : <p className="msg loop-i">{m.goals_intro()}</p>}
                  <div className="acts">
                    <button
                      ref={opener}
                      type="button"
                      className="btn"
                      onClick={() => {
                        setProblem(null);
                        setWriting(true);
                      }}
                    >
                      {m.goals_write()}
                    </button>
                  </div>
                </>
              )}
              {problem ? (
                <p className="err" role="alert">
                  <Icon name="i-alert" />
                  <span>{goalProblem(problem)}</span>
                </p>
              ) : null}
            </div>
          )}
          {past.length ? (
            <details className="sig-past">
              <summary>{m.goals_past({ count: String(past.length) })}</summary>
              {past.map(view)}
            </details>
          ) : null}
        </>
      ) : (
        <p className="pg-empty" role="status">
          {failed ? m.error_network() : m.tools_loading()}
        </p>
      )}
    </section>
  );
}

function waitText(goal: Goal, nextReadAt: string): string {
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
      return m.goals_wait_figure();
    case 'early':
      return m.goals_wait_early({ date: dateOf(goal.waitsUntil!) });
    case 'failure':
      return m.goals_wait_failure();
    default:
      return m.goals_wait_next({ date: dateOf(nextReadAt) });
  }
}

function GoalView({
  slug,
  goal,
  nextReadAt,
  busy,
  act,
}: Readonly<{ slug: string; goal: Goal; nextReadAt: string; busy: boolean; act: Act }>) {
  const lang = getLocale();
  const [asking, setAsking] = useState<'limits' | 'stop' | null>(null);
  const [tries, setTries] = useState(goal.tries);
  const [until, setUntil] = useState(goal.until);
  const about = `goal-${goal.id}`;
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
  return (
    <div className="box-b goal">
      <div>
        <b id={about}>{goal.phrase[lang]}</b>
        <p>
          <span className={end ? end.tone : 'state ok'}>
            <i aria-hidden="true" />
            {end ? end.label() : m.goals_running()}
          </span>{' '}
          {end ? dateOf(goal.endedAt!) : waitText(goal, nextReadAt)}
          {goal.writtenIn === 'assistant' ? ` ${m.goals_from_chat()}` : null}
        </p>
      </div>
      <dl className="goal-n">
        {(
          [
            [m.goals_start(), goal.start],
            [end ? m.goals_at_end() : m.goals_now(), goal.now],
            [m.goals_aim(), goal.aim],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="num">{value[lang]}</dd>
          </div>
        ))}
      </dl>
      {goal.attempts.length ? (
        <>
          <table className="tbl fig goal-t">
            <thead>
              <tr>
                <th scope="col">{m.goals_try({ count: String(goal.tries) })}</th>
                <th scope="col" className="r">
                  {m.goals_before()}
                </th>
                <th scope="col" className="r">
                  {m.goals_after()}
                </th>
              </tr>
            </thead>
            <tbody>
              {goal.attempts.map((one) => (
                <tr key={one.number}>
                  <th scope="row">
                    {one.spec ? (
                      <a className="lnk" href={`/projects/${slug}/specs/${one.spec.id}`}>
                        {one.spec.number} {one.title}
                      </a>
                    ) : (
                      one.title
                    )}
                  </th>
                  <td className="r num">{one.before[lang]}</td>
                  <td className={one.measured ? 'r num' : 'r goal-w'}>
                    {one.measured ? (
                      <b>{one.after[lang]}</b>
                    ) : (
                      <span className="none">
                        {!one.spec || one.spec.state === 'abandoned'
                          ? m.goals_dropped()
                          : end
                            ? m.goals_not_measured()
                            : m.goals_not_yet()}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {goal.attempts.some((one) => one.measured) ? (
            <p className="st-note">{m.goals_no_proof()}</p>
          ) : null}
        </>
      ) : null}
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
      ) : (
        <div className="acts">
          {asking === 'stop' ? (
            <>
              {button(m.goals_stop_sure(), () => void act('POST', `/${goal.id}/stop`), 'btn pri')}
              {button(m.goals_stop_keep(), () => setAsking(null))}
            </>
          ) : (
            <>
              {goal.unseen
                ? button(m.loops_seen(), () => void act('POST', `/${goal.id}/seen`), 'btn pri')
                : null}
              {goal.waits === 'failure' ? (
                <a className="btn" href="/connections?tab=agents">
                  {m.goals_link_agent()}
                </a>
              ) : null}
              {goal.waits === 'online' ? (
                <a className="btn" href="#live-h">
                  {m.goals_go_live()}
                </a>
              ) : null}
              {end ? (
                goal.unseen ? null : (
                  button(m.loops_remove(), () => void act('DELETE', `/${goal.id}`))
                )
              ) : (
                <>
                  {button(m.goals_limits(), () => setAsking('limits'))}
                  {button(m.goals_stop(), () => setAsking('stop'))}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
