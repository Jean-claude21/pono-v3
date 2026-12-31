import { useEffect, useRef, useState } from 'react';
import { Icon } from '@pono/design';
import type { InstructionView } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { dateOf } from '@/releases/parts.tsx';
import { Fold } from '@/shell/Fold.tsx';
import { ServerLogo, ToolLogo } from '@/tools/ToolLogo.tsx';
import { instructionProblem, KIND_LABEL, STATE, whyNot } from './labels.ts';
import type { Instructions } from './useInstructions.ts';

/** « Your instructions »: each in the person's words, where it is, and what can be done with it. */
export function InstructionList({
  slug,
  all,
  onOpen,
}: Readonly<{ slug: string; all: Instructions; onOpen: (id: string) => void }>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLElement>(null);
  const there = Boolean(all.list?.length);
  useEffect(() => {
    if (there && window.location.hash === '#instructions') box.current?.scrollIntoView();
  }, [there]);
  async function act(method: 'POST' | 'DELETE', path: string) {
    setBusy(true);
    setProblem(await all.act(method, path));
    setBusy(false);
  }
  return (
    <section id="instructions" ref={box} className="box" aria-labelledby="instructions-h">
      <header className="box-h">
        <h2 id="instructions-h">{m.instr_title()}</h2>
        <span className="sp" />
        <Fold id="goal.instructions" title={m.instr_title()} />
      </header>
      {all.list?.length ? (
        <ul className="ll sayl">
          {all.list.map((one) => (
            <Row key={one.id} slug={slug} one={one} busy={busy} act={act} onOpen={onOpen} />
          ))}
        </ul>
      ) : null}
      <div className="box-b stack">
        <p className="st-note" role={all.list ? undefined : 'status'}>
          {all.list ? m.instr_add() : all.failed ? m.error_network() : m.tools_loading()}
        </p>
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{instructionProblem(problem)}</span>
          </p>
        ) : null}
      </div>
    </section>
  );
}

function Row({
  slug,
  one,
  busy,
  act,
  onOpen,
}: Readonly<{
  slug: string;
  one: InstructionView;
  busy: boolean;
  act: (method: 'POST' | 'DELETE', path: string) => Promise<void>;
  onOpen: (id: string) => void;
}>) {
  const [removing, setRemoving] = useState(false);
  const about = `instruction-${one.id}`;
  const state = one.waits && one.state === 'on' ? null : STATE[one.state];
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
  const toLink = one.state === 'needs_link' || one.state === 'needs_choice';
  return (
    <li className="ll-d">
      <details open={one.waits || toLink || one.state === 'asked' || one.state === 'unread'}>
        <summary>
          {one.tool ? (
            one.tool.kind ? (
              <ToolLogo kind={one.tool.kind} />
            ) : (
              <ServerLogo name={one.tool.name} />
            )
          ) : (
            <span className="agent-logo" aria-hidden="true">
              <Icon name={one.reading?.kind === 'watch' ? 'i-chart' : 'i-list'} />
            </span>
          )}
          <b id={about}>{one.said}</b>
          <span className={state?.tone ?? 'state wait'}>
            <i aria-hidden="true" />
            {state?.label() ?? m.instr_state_news()}
          </span>
        </summary>
        {one.reading ? (
          <p>
            {KIND_LABEL[one.reading.kind]()} · {one.reading.when} → {one.reading.does}
            {one.answer ? ` (${one.answer})` : null}
          </p>
        ) : null}
        {one.last ? (
          <p>{m.instr_last({ date: dateOf(one.last.at), text: one.last.text })}</p>
        ) : one.state === 'on' && one.follows ? (
          <p>{m.instr_first()}</p>
        ) : null}
        {one.why ? <p>{whyNot(one.why)}</p> : null}
        {one.writtenIn === 'assistant' ? <p>{m.instr_from_chat()}</p> : null}
        <div className="acts">
          {removing ? (
            <>
              {button(m.instr_remove_sure(), () => void act('DELETE', `/${one.id}`), 'btn pri')}
              {button(m.loops_remove_keep(), () => setRemoving(false))}
            </>
          ) : (
            <>
              {one.waits
                ? button(m.loops_seen(), () => void act('POST', `/${one.id}/seen`), 'btn pri')
                : null}
              {toLink ? (
                <a
                  className="btn pri"
                  href={`/projects/${slug}?tab=tools&view=tools`}
                  aria-describedby={about}
                >
                  {one.state === 'needs_link'
                    ? m.instr_link({ tool: one.tool?.name ?? '' })
                    : m.instr_choose({ tool: one.tool?.name ?? '' })}
                </a>
              ) : null}
              {one.specId ? (
                <a
                  className="btn"
                  href={`/projects/${slug}/specs/${one.specId}`}
                  aria-describedby={about}
                >
                  {m.instr_see_change()}
                </a>
              ) : null}
              {['asked', 'unread', 'reading'].includes(one.state)
                ? button(m.instr_check(), () => onOpen(one.id), 'btn')
                : one.state === 'paused'
                  ? button(m.loops_resume(), () => void act('POST', `/${one.id}/resume`), 'btn')
                  : button(m.loops_pause(), () => void act('POST', `/${one.id}/pause`))}
              {button(m.instr_remove(), () => setRemoving(true))}
            </>
          )}
        </div>
      </details>
    </li>
  );
}
