import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@pono/design';
import type { LoopsResponse, SignalsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { Fold } from '@/shell/Fold.tsx';
import { send } from '@/tools/useTools.ts';
import { loopProblem } from '@/releases/labels.ts';
import { LoopForm } from './LoopForm.tsx';
import { dateOf } from '@/releases/parts.tsx';

type Loop = LoopsResponse['loops'][number];

const RESULT: Record<NonNullable<Loop['last']>['result'], () => string> = {
  met: m.loops_met,
  quiet: m.loops_quiet,
  unknown: m.loops_unknown,
  small: m.loops_small,
  early: m.loops_early,
};

/** The sentences the person wrote on their figures, and what each did (spec 042). */
export function Loops({
  slug,
  watching,
  moved,
}: Readonly<{ slug: string; watching: boolean; moved: SignalsResponse }>) {
  const [read, setRead] = useState<LoopsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** The sentence being written: a new one, one of the examples, or the loop it replaces. */
  const [writing, setWriting] = useState<{ from: Partial<Loop>; id: string | null } | null>(null);
  const [refused, setRefused] = useState<readonly { slug: string; code: string }[]>([]);
  const box = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const base = `/v1/projects/${slug}/loops`;
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setRead((await response.json()) as LoopsResponse);
  }, [base]);
  useEffect(() => {
    if (watching) void load();
  }, [watching, load, moved]);
  const there = read !== null;
  useEffect(() => {
    if (there && window.location.hash === '#loops') box.current?.scrollIntoView();
  }, [there]);

  async function act(method: 'POST' | 'DELETE', path: string) {
    setBusy(path);
    setProblem(await send(method, `${base}${path}`));
    await load();
    setBusy(null);
  }
  function close() {
    setWriting(null);
    // The button comes back once the form is gone.
    requestAnimationFrame(() => opener.current?.focus());
  }
  const open = (from: Partial<Loop>, id: string | null) => {
    setProblem(null);
    setRefused([]);
    setWriting({ from, id });
  };

  const lang = getLocale();
  return (
    <section id="loops" ref={box} className="box" aria-labelledby="loops-h">
      <header className="box-h">
        <h2 id="loops-h">{m.loops_title()}</h2>
        <span className="sp" />
        <Fold id="goal.loops" title={m.loops_title()} />
      </header>
      {read ? (
        <>
          {read.loops.length ? (
            <ul className="ll">
              {read.loops.map((loop) =>
                writing?.id === loop.id ? null : (
                  <Row
                    key={loop.id}
                    slug={slug}
                    loop={loop}
                    nextReadAt={read.nextReadAt}
                    busy={busy !== null || writing !== null}
                    act={act}
                    edit={() => open(loop, loop.id)}
                  />
                ),
              )}
            </ul>
          ) : null}
          <div className="box-b stack">
            {writing ? (
              <LoopForm
                key={writing.id ?? 'new'}
                slug={slug}
                read={read}
                from={writing.from}
                id={writing.id}
                onCancel={close}
                onKept={async (others) => {
                  setRefused(others);
                  await load();
                  close();
                }}
              />
            ) : (
              <>
                {read.loops.length ? null : <p className="msg loop-i">{m.loops_intro()}</p>}
                {read.loops.length === 0 && read.templates.length ? (
                  <div className="loop-x">
                    <h3 className="sub-h">{m.loops_examples()}</h3>
                    <ul>
                      {read.templates.map((one) => (
                        <li key={`${one.measure} ${one.test}`}>
                          <span id={`loop-${one.measure}-${one.test}`}>{one.phrase[lang]}</span>
                          <button
                            type="button"
                            className="btn"
                            aria-describedby={`loop-${one.measure}-${one.test}`}
                            onClick={() => open(one, null)}
                          >
                            {m.loops_use()}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="acts">
                  <button
                    ref={opener}
                    type="button"
                    className={read.loops.length ? 'btn' : 'btn pri'}
                    onClick={() => open({}, null)}
                  >
                    {m.loops_write()}
                  </button>
                </div>
              </>
            )}
            {refused.map((other) => (
              <Refused
                key={other.slug}
                text={m.loops_refused({
                  name: read.others.find((o) => o.slug === other.slug)?.name ?? other.slug,
                  why: loopProblem(other.code),
                })}
              />
            ))}
            {problem ? <Refused text={loopProblem(problem)} /> : null}
          </div>
        </>
      ) : (
        <p className="pg-empty" role="status">
          {failed ? m.error_network() : m.tools_loading()}
        </p>
      )}
    </section>
  );
}

function Refused({ text }: Readonly<{ text: string }>) {
  return (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      <span>{text}</span>
    </p>
  );
}

function Row({
  slug,
  loop,
  nextReadAt,
  busy,
  act,
  edit,
}: Readonly<{
  slug: string;
  loop: Loop;
  nextReadAt: string;
  busy: boolean;
  act: (method: 'POST' | 'DELETE', path: string) => Promise<void>;
  edit: () => void;
}>) {
  const lang = getLocale();
  const [removing, setRemoving] = useState(false);
  const about = `loop-${loop.id}`;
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
  return (
    <li className="ll-d">
      <details open={loop.waits && !loop.paused}>
        <summary>
          <b id={about}>{loop.phrase[lang]}</b>
          <span className={loop.paused ? 'state idle' : loop.waits ? 'state wait' : 'state ok'}>
            <i aria-hidden="true" />
            {loop.paused ? m.loops_paused() : loop.waits ? m.loops_waits() : m.loops_on()}
          </span>
        </summary>
        <p>
          {loop.last
            ? `${m.loops_last({ date: dateOf(loop.last.at), figure: loop.last.text[lang] })} ${RESULT[loop.last.result]()}`
            : loop.paused
              ? m.loops_not_read()
              : m.loops_first({ date: dateOf(nextReadAt) })}
          {loop.writtenIn === 'assistant' ? ` ${m.loops_from_chat()}` : null}
        </p>
        <div className="acts">
          {removing ? (
            <>
              {button(m.loops_remove_sure(), () => void act('DELETE', `/${loop.id}`), 'btn pri')}
              {button(m.loops_remove_keep(), () => setRemoving(false))}
            </>
          ) : (
            <>
              {loop.waits && !loop.paused
                ? button(m.loops_seen(), () => void act('POST', `/${loop.id}/seen`), 'btn pri')
                : null}
              {loop.spec ? (
                <a
                  className="btn"
                  href={`/projects/${slug}/specs/${loop.spec.id}`}
                  aria-describedby={about}
                >
                  {m.loops_see_spec({ number: loop.spec.number })}
                </a>
              ) : null}
              {button(m.loops_edit(), edit)}
              {loop.paused
                ? button(m.loops_resume(), () => void act('POST', `/${loop.id}/resume`), 'btn')
                : button(m.loops_pause(), () => void act('POST', `/${loop.id}/pause`))}
              {button(m.loops_remove(), () => setRemoving(true))}
            </>
          )}
        </div>
      </details>
    </li>
  );
}
