import { useEffect, useId, useRef, useState } from 'react';
import type { InstructionView } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { ServerLogo, ToolLogo } from '@/tools/ToolLogo.tsx';
import { instructionProblem, KIND_LABEL, whyNot } from './labels.ts';
import type { Instructions } from './useInstructions.ts';

const EXAMPLES = [
  m.instr_example_tool,
  m.instr_example_mail,
  m.instr_example_figure,
  m.instr_example_rule,
];
const LEVELS = [
  ['signal', m.instr_level_signal],
  ['propose', m.instr_level_propose],
  ['build', m.instr_level_build],
] as const;

/**
 * One line, always at the bottom of the goal (spec 073): what to follow, to do, or with which tool.
 * What Pono understood opens above it; nothing is held to before the person keeps it.
 */
export function SayBar({
  slug,
  all,
  open,
  onOpen,
}: Readonly<{
  slug: string;
  all: Instructions;
  /** The sentence shown above the line. */
  open: InstructionView | null;
  onOpen: (id: string | null) => void;
}>) {
  const [text, setText] = useState('');
  const [again, setAgain] = useState<string | null>(null);
  const [examples, setExamples] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const focus = () => requestAnimationFrame(() => field.current?.focus());

  async function say(words: string) {
    if (!words.trim() || busy) return;
    setBusy(true);
    setProblem(null);
    const said = await all.say(words.trim(), getLocale(), again ?? undefined);
    setBusy(false);
    if ('problem' in said) return setProblem(said.problem);
    setText('');
    setAgain(null);
    setExamples(false);
    onOpen(said.view.id);
  }
  function correct(view: InstructionView) {
    setText(view.said);
    setAgain(view.id);
    onOpen(null);
    focus();
  }

  const shown = open && ['asked', 'reading', 'unread'].includes(open.state) ? open : null;
  return (
    <div className="saybar">
      {shown ? (
        <Understood
          key={`${shown.id} ${shown.state}`}
          slug={slug}
          view={shown}
          all={all}
          onCorrect={() => correct(shown)}
          onClose={() => {
            onOpen(null);
            focus();
          }}
        />
      ) : (
        <>
          {examples ? (
            <section className="got" aria-labelledby={`${id}-x`}>
              <h2 id={`${id}-x`}>{m.instr_examples_title()}</h2>
              <ul className="exs">
                {EXAMPLES.map((example) => (
                  <li key={example()}>
                    <button
                      type="button"
                      onClick={() => {
                        setText(example());
                        setExamples(false);
                        focus();
                      }}
                    >
                      {example()}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <form
            className="sayf"
            onSubmit={(event) => {
              event.preventDefault();
              void say(text);
            }}
          >
            <label className="sr" htmlFor={id}>
              {m.instr_field()}
            </label>
            <input
              ref={field}
              id={id}
              className="in-t"
              autoComplete="off"
              maxLength={400}
              placeholder={m.instr_field()}
              value={text}
              aria-invalid={problem ? true : undefined}
              onChange={(event) => setText(event.target.value)}
            />
            <button
              type="button"
              className="btn ghost sayx"
              aria-expanded={examples}
              onClick={() => setExamples(!examples)}
            >
              {m.instr_examples()}
            </button>
            <button type="submit" className="btn pri" disabled={busy || !text.trim()}>
              {busy ? m.instr_sending() : m.instr_send()}
            </button>
          </form>
          {again ? (
            <p className="st-note">
              {m.instr_again()}{' '}
              <button
                type="button"
                className="lnk"
                onClick={() => {
                  setAgain(null);
                  setText('');
                }}
              >
                {m.instr_again_stop()}
              </button>
            </p>
          ) : null}
          {problem ? (
            <p className="err" role="alert">
              {instructionProblem(problem)}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

/** « Here is what Pono understood »: when, what, with which tool, how far; at most one question. */
function Understood({
  slug,
  view,
  all,
  onCorrect,
  onClose,
}: Readonly<{
  slug: string;
  view: InstructionView;
  all: Instructions;
  onCorrect: () => void;
  onClose: () => void;
}>) {
  const [answer, setAnswer] = useState<number | null>(null);
  const [level, setLevel] = useState<string>(view.level);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const { reading } = view;

  async function drop() {
    setBusy(true);
    const failed = await all.act('DELETE', `/${view.id}`);
    setBusy(false);
    if (failed) setProblem(failed);
    else onClose();
  }
  async function keep() {
    if (reading?.question && answer === null) return setProblem('instruction_answer');
    setBusy(true);
    const said = await all.keep(view.id, { answer, level });
    setBusy(false);
    if ('problem' in said) setProblem(said.problem);
    else onClose();
  }
  const refused = problem ? (
    <p className="err" role="alert">
      {instructionProblem(problem)}
    </p>
  ) : null;

  if (view.state !== 'asked' || !reading)
    return (
      <section className="got" aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`} ref={title} tabIndex={-1}>
          {view.state === 'unread'
            ? m.instr_unread_title()
            : view.why
              ? m.instr_waits_title()
              : m.instr_reading_title()}
        </h2>
        <p className="msg">{m.instr_quoted({ said: view.said })}</p>
        <p className="st-note" role="status">
          {view.why
            ? view.state === 'unread'
              ? view.why
              : `${whyNot(view.why)} ${m.instr_waits_note()}`
            : view.state === 'unread'
              ? m.instr_unread_note()
              : m.instr_reading_note()}
        </p>
        <div className="acts">
          <button type="button" className="btn pri" onClick={onCorrect} disabled={busy}>
            {m.instr_correct()}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {m.instr_close()}
          </button>
          <button type="button" className="btn ghost" onClick={() => void drop()} disabled={busy}>
            {m.instr_remove()}
          </button>
        </div>
        {refused}
      </section>
    );

  const acts = reading.kind === 'watch' && reading.weekday === null;
  return (
    <section className="got" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} ref={title} tabIndex={-1}>
        {m.instr_understood()}
      </h2>
      <dl className="got-l">
        <div>
          <dt>{KIND_LABEL[reading.kind]()}</dt>
          <dd>{m.instr_quoted({ said: view.said })}</dd>
        </div>
        <div>
          <dt>{m.instr_when()}</dt>
          <dd>{reading.when}</dd>
        </div>
        <div>
          <dt>{m.instr_does()}</dt>
          <dd>{reading.does}</dd>
        </div>
        {view.tool ? (
          <div>
            <dt>{m.instr_with()}</dt>
            <dd className="with">
              {view.tool.kind ? (
                <ToolLogo kind={view.tool.kind} />
              ) : (
                <ServerLogo name={view.tool.name} />
              )}
              <span>{view.tool.name}</span>
              <a className="lnk" href={`/projects/${slug}?tab=tools&view=tools`}>
                {m.instr_tools_page()}
              </a>
            </dd>
          </div>
        ) : null}
        {reading.question ? (
          <div>
            <dt>{m.instr_question()}</dt>
            <dd>
              <fieldset className="opt">
                <legend>{reading.question.text}</legend>
                {reading.question.options.map((option, i) => (
                  <label key={option}>
                    <input
                      type="radio"
                      name={`${id}-q`}
                      checked={answer === i}
                      onChange={() => {
                        setAnswer(i);
                        setProblem(null);
                      }}
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </fieldset>
            </dd>
          </div>
        ) : null}
        {acts ? (
          <div>
            <dt>
              <label htmlFor={`${id}-l`}>{m.instr_level()}</label>
            </dt>
            <dd>
              <select
                id={`${id}-l`}
                className="sel"
                value={level}
                onChange={(event) => setLevel(event.target.value)}
              >
                {LEVELS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label()}
                  </option>
                ))}
              </select>
            </dd>
          </div>
        ) : null}
      </dl>
      {acts && view.tool ? <p className="st-note">{m.instr_safe()}</p> : null}
      {view.tool ? <p className="st-note">{m.instr_tool_later()}</p> : null}
      <div className="acts">
        <button type="button" className="btn pri" onClick={() => void keep()} disabled={busy}>
          {m.instr_keep()}
        </button>
        <button type="button" className="btn" onClick={onCorrect} disabled={busy}>
          {m.instr_correct()}
        </button>
        <button type="button" className="btn ghost" onClick={() => void drop()} disabled={busy}>
          {m.instr_drop()}
        </button>
      </div>
      {refused}
    </section>
  );
}
