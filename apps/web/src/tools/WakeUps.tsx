import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Icon } from '@pono/design';
import type { WakeUpsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { moment } from '@/board/labels.ts';
import { CopyLine } from '@/shell/CopyLine.tsx';
import { Arrivals } from './Arrivals.tsx';
import { BellForm, type Bell } from './BellForm.tsx';
import { bellProblem } from './labels.ts';
import { send } from './useTools.ts';

export type Act = (
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
) => Promise<void>;

/** What wakes Pono on this project, and what came of it (spec 049). */
export function WakeUps({ slug, on }: Readonly<{ slug: string; on: boolean }>) {
  const [read, setRead] = useState<WakeUpsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const base = `/v1/projects/${slug}/wake-ups`;
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setRead((await response.json()) as WakeUpsResponse);
  }, [base]);
  useEffect(() => {
    if (!on) return;
    void load();
    // Told when something comes: the page asks nothing by itself.
    const events = new EventSource(`/v1/projects/${slug}/releases/events`);
    events.addEventListener('moved', () => void load());
    return () => events.close();
  }, [on, slug, load]);

  const act: Act = async (method, path, body) => {
    setBusy(true);
    setProblem(await send(method, `${base}${path}`, body));
    await load();
    setBusy(false);
  };

  if (!read)
    return (
      <p className="box pg-empty" role="status">
        {failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  return (
    <>
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{bellProblem(problem)}</span>
        </p>
      ) : null}
      <div className="g-2">
        <div className="stack">
          <Sources sources={read.sources} busy={busy} act={act} />
          <Bells slug={slug} bells={read.bells} busy={busy} act={act} load={load} />
        </div>
        <Arrivals slug={slug} arrivals={read.arrivals} busy={busy} act={act} />
      </div>
    </>
  );
}

function Sources({
  sources,
  busy,
  act,
}: Readonly<{ sources: WakeUpsResponse['sources']; busy: boolean; act: Act }>) {
  const id = useId();
  const row = (key: 'issues' | 'remarks', name: string, note: string) => (
    <li>
      <div>
        <b id={`${id}-${key}`}>{name}</b>
        <small id={`${id}-${key}-n`}>{note}</small>
      </div>
      <button
        type="button"
        role="switch"
        className="swl"
        aria-checked={sources![key]}
        aria-labelledby={`${id}-${key}`}
        aria-describedby={`${id}-${key}-n`}
        disabled={busy}
        onClick={() => void act('PUT', '/sources', { [key]: !sources![key] })}
      >
        <span className={sources![key] ? 'sw2 on' : 'sw2'} />
      </button>
    </li>
  );
  return (
    <section className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.wakes_sources()}</h2>
      </header>
      <div className="box-b">
        <p className="msg">{sources ? m.wakes_intro() : m.wakes_no_code()}</p>
      </div>
      {sources ? (
        <ul className="ll wk-s">
          {row('issues', m.wakes_issues(), m.wakes_issues_note())}
          {row('remarks', m.wakes_remarks(), m.wakes_remarks_note())}
        </ul>
      ) : null}
    </section>
  );
}

function Bells({
  slug,
  bells,
  busy,
  act,
  load,
}: Readonly<{
  slug: string;
  bells: Bell[];
  busy: boolean;
  act: Act;
  load: () => Promise<void>;
}>) {
  const id = useId();
  /** The bell being changed, « new », or none. */
  const [writing, setWriting] = useState<string | null>(null);
  /** Those there before the one just made: that one is shown open, with its address. */
  const [before, setBefore] = useState<readonly string[]>(() => bells.map((b) => b.id));
  const opener = useRef<HTMLButtonElement>(null);
  function close() {
    setWriting(null);
    requestAnimationFrame(() => opener.current?.focus());
  }
  const form = (bell: Bell | null) => (
    <BellForm
      slug={slug}
      bell={bell}
      onCancel={close}
      onKept={async () => {
        setBefore(bells.map((b) => b.id));
        await load();
        close();
      }}
    />
  );
  return (
    <section id="bells" className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.bells_title()}</h2>
      </header>
      {bells.length ? (
        <ul className="ll">
          {bells.map((bell) =>
            writing === bell.id ? (
              <li key={bell.id} className="ll-d wk-f">
                {form(bell)}
              </li>
            ) : (
              <Row
                key={bell.id}
                bell={bell}
                fresh={!before.includes(bell.id)}
                busy={busy || writing !== null}
                act={act}
                edit={() => setWriting(bell.id)}
              />
            ),
          )}
        </ul>
      ) : null}
      <div className="box-b stack">
        {writing === 'new' ? (
          form(null)
        ) : (
          <>
            {bells.length ? null : <p className="msg loop-i">{m.bells_intro()}</p>}
            <div className="acts">
              <button
                ref={opener}
                type="button"
                className={bells.length ? 'btn' : 'btn pri'}
                disabled={writing !== null}
                onClick={() => setWriting('new')}
              >
                {m.bells_add()}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Row({
  bell,
  fresh,
  busy,
  act,
  edit,
}: Readonly<{ bell: Bell; fresh: boolean; busy: boolean; act: Act; edit: () => void }>) {
  const [sure, setSure] = useState<'address' | 'remove' | null>(null);
  const about = `bell-${bell.id}`;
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
  const { name, ask, level, paused } = bell;
  return (
    <li className="ll-d">
      <details open={fresh}>
        <summary>
          <b id={about}>{name}</b>
          <span className={paused ? 'state idle' : bell.rangAt ? 'state ok' : 'state'}>
            <i aria-hidden="true" />
            {paused
              ? m.bells_off()
              : bell.rangAt
                ? m.bells_rang({ date: moment(bell.rangAt) })
                : m.bells_never()}
          </span>
        </summary>
        <p>{ask || (level === 'note' ? m.bells_only_note() : m.bells_only_signal())}</p>
        <div className="wk-a">
          <span>{m.bells_address()}</span>
          <CopyLine text={bell.address} label={m.bells_address_name({ name })} />
          <small>{m.bells_address_note()}</small>
        </div>
        <div className="acts">
          {sure ? (
            <>
              {sure === 'address'
                ? button(
                    m.bells_replace_sure(),
                    () => void act('POST', `/bells/${bell.id}/address`),
                    'btn danger',
                  )
                : button(
                    m.bells_remove_sure(),
                    () => void act('DELETE', `/bells/${bell.id}`),
                    'btn danger',
                  )}
              {button(m.bells_cancel(), () => setSure(null))}
            </>
          ) : (
            <>
              {button(m.bells_edit(), edit, 'btn')}
              {button(
                paused ? m.bells_resume() : m.bells_pause(),
                () => void act('PUT', `/bells/${bell.id}`, { name, ask, level, paused: !paused }),
              )}
              {button(m.bells_replace(), () => setSure('address'))}
              {button(m.bells_remove(), () => setSure('remove'))}
            </>
          )}
        </div>
      </details>
    </li>
  );
}
