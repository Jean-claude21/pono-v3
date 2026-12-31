import { useEffect, useState } from 'react';
import { Icon } from '@pono/design';
import type { SignalsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { Fold } from '@/shell/Fold.tsx';
import { send } from '@/tools/useTools.ts';
import { packagesNote } from '@/roadmap/Upkeep.tsx';
import { signalProblem } from './labels.ts';
import { dateOf } from './parts.tsx';

type Signal = SignalsResponse['signals'][number];

/** What broke since the application is online, and the one thing to do about each (spec 028). */
export function Signals({
  slug,
  read,
  load,
}: Readonly<{ slug: string; read: SignalsResponse; load: () => Promise<void> }>) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The list is read after the page: a link to it scrolls once it is there.
  useEffect(() => {
    if (window.location.hash === '#signals')
      document.getElementById('signals')?.scrollIntoView({ block: 'start' });
  }, []);
  const current = read.signals.filter((s) => s.state === 'open' || s.state === 'fixing');
  const past = read.signals.filter((s) => s.state === 'fixed' || s.state === 'ignored');
  const open = current.some((s) => s.state === 'open');
  // No news is good news only when the application can give some.
  const unseen = !read.live || !read.reports;

  async function act(path: string) {
    setBusy(path);
    setProblem(null);
    const code = await send('POST', `/v1/projects/${slug}/signals${path}`, { locale: getLocale() });
    await load();
    setBusy(null);
    setProblem(code);
  }

  const row = (signal: Signal) => (
    <Row key={signal.id} slug={slug} signal={signal} busy={busy} act={act} />
  );
  return (
    <section id="signals" className="box" aria-labelledby="signals-h">
      <header className="box-h">
        <h2 id="signals-h">{m.signals_title()}</h2>
        <span className="sp" />
        <span
          className={
            open ? 'state bad' : current.length ? 'state wait' : unseen ? 'state idle' : 'state ok'
          }
          role="status"
        >
          <i aria-hidden="true" />
          {current.length === 0
            ? unseen
              ? read.live
                ? m.signals_unseen()
                : m.signals_stopped()
              : m.signals_none()
            : current.length === 1
              ? m.signals_one()
              : m.signals_many({ count: String(current.length) })}
        </span>
        <Fold id="app.signals" title={m.signals_title()} />
      </header>
      {current.length ? <ul className="sig-l">{current.map(row)}</ul> : null}
      <div className="box-b stack">
        {read.live ? (
          <p className="st-note">
            {read.lookedAt
              ? m.signals_looked({ date: dateOf(read.lookedAt) })
              : m.signals_look_soon()}
          </p>
        ) : (
          <p className="st-note">{m.signals_not_live()}</p>
        )}
        {read.live ? <p className="st-note">{packagesNote(read)}</p> : null}
        {read.setupSpec ? (
          <p className="otl-w">
            {m.signals_setup_doing()}{' '}
            <a className="lnk" href={`/projects/${slug}/specs/${read.setupSpec}`}>
              {m.release_see_spec()}
            </a>
          </p>
        ) : read.reports && read.tracker?.ready !== false ? null : (
          <>
            <p className="otl-w">
              {read.reports
                ? m.signals_tracker_missing({ name: read.tracker!.name })
                : m.signals_setup_missing()}
            </p>
            <div className="acts">
              <button
                type="button"
                className="btn"
                disabled={busy !== null}
                onClick={() => void act('/setup')}
              >
                {busy === '/setup' ? m.release_starting() : m.signals_setup()}
              </button>
            </div>
          </>
        )}
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{signalProblem(problem)}</span>
          </p>
        ) : null}
        {read.tracker ? (
          <p className="st-note">
            <a className="lnk" href={read.tracker.page} target="_blank" rel="noreferrer">
              {m.tool_errors_see({ name: read.tracker.name })}
            </a>
          </p>
        ) : null}
        <p className="st-note">
          <a className="lnk" href={`/projects/${slug}?tab=settings#autonomy`}>
            {m.signals_choose()}
          </a>
        </p>
      </div>
      {past.length ? (
        <details className="sig-past">
          <summary>{m.signals_past({ count: String(past.length) })}</summary>
          <ul className="sig-l">{past.map(row)}</ul>
        </details>
      ) : null}
    </section>
  );
}

const titleOf = ({ kind, path }: Signal) =>
  kind === 'down'
    ? m.signal_down()
    : kind === 'checks'
      ? m.signal_checks()
      : kind === 'package'
        ? m.signal_package()
        : kind === 'old'
          ? m.signal_old()
          : path && path !== '/'
            ? m.signal_error_on({ page: path })
            : m.signal_error();

function stateOf(signal: Signal): string {
  if (signal.state === 'fixed') return m.signal_fixed();
  if (signal.state === 'ignored') return m.signal_ignored();
  if (signal.state === 'fixing')
    return signal.spec?.accepted ? m.signal_accepted() : m.signal_fixing();
  return signal.returned ? m.signal_returned() : m.signal_open();
}

function Row({
  slug,
  signal,
  busy,
  act,
}: Readonly<{
  slug: string;
  signal: Signal;
  busy: string | null;
  act: (path: string) => Promise<void>;
}>) {
  const { id, kind, state, spec, count } = signal;
  const about = `signal-${id}`;
  const seen =
    kind === 'error'
      ? count === 1
        ? m.signal_seen_once({ date: dateOf(signal.lastAt) })
        : m.signal_seen({
            count: String(count),
            first: dateOf(signal.firstAt),
            last: dateOf(signal.lastAt),
          })
      : m.signal_since({ date: dateOf(signal.firstAt) });
  return (
    <li>
      <div>
        <b id={about}>{titleOf(signal)}</b>
        <p>
          {stateOf(signal)} {seen}
        </p>
        <code>{signal.message}</code>
      </div>
      <div className="acts">
        {spec && state !== 'ignored' ? (
          <a className="btn" href={`/projects/${slug}/specs/${spec.id}`} aria-describedby={about}>
            {m.signal_see_repair({ number: spec.number })}
          </a>
        ) : null}
        {state === 'open' || state === 'ignored' ? (
          <button
            type="button"
            className={state === 'open' ? 'btn pri' : 'btn'}
            disabled={busy !== null}
            aria-describedby={about}
            onClick={() => void act(`/${id}/repair`)}
          >
            {busy === `/${id}/repair` ? m.release_starting() : m.signal_repair()}
          </button>
        ) : null}
        {state === 'open' ? (
          <button
            type="button"
            className="btn ghost"
            disabled={busy !== null}
            aria-describedby={about}
            onClick={() => void act(`/${id}/ignore`)}
          >
            {m.signal_ignore()}
          </button>
        ) : null}
      </div>
    </li>
  );
}
