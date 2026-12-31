import { useState } from 'react';
import type { Answer, ObjectiveSheet } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import type { Draft } from './draft.ts';

/** One question at a time, each with an advised answer, « choose for me » and free words (C3). */
export function Ask({
  draft,
  sheet,
  sure,
  sheets,
  at,
  lang,
  onSheet,
  onAnswer,
  onBack,
  onSkip,
}: Readonly<{
  draft: Draft;
  sheet: ObjectiveSheet;
  /** The sentence named this sheet; else the person is told nothing did. */
  sure: boolean;
  sheets: readonly ObjectiveSheet[];
  at: number;
  lang: 'fr' | 'en';
  onSheet: (id: string) => void;
  onAnswer: (answer: Answer) => void;
  onBack: (() => void) | null;
  onSkip: () => void;
}>) {
  const [own, setOwn] = useState('');
  const question = sheet.questions[at] ?? sheet.questions[0]!;
  const said = draft.answers[at];
  return (
    <div className="stack nw">
      <div className="talk">
        <p className="me">{draft.idea}</p>
        <p className="po">
          {sure ? m.start_kind_read() : m.start_kind_unsure()}{' '}
          <select
            className="sel"
            aria-label={m.start_kind()}
            value={sheet.id}
            onChange={(e) => onSheet(e.target.value)}
          >
            {sheets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label[lang]}
              </option>
            ))}
          </select>
        </p>
        {sheet.questions.slice(0, at).map((q, i) => {
          const answer = draft.answers[i];
          return answer ? (
            <div key={q.id} className="talk">
              <p className="po">{q.ask[lang]}</p>
              <p className="me">
                {'text' in answer ? answer.text : q.options[answer.option]?.label[lang]}
              </p>
            </div>
          ) : null;
        })}
      </div>
      <section className="qq" aria-labelledby="q-h">
        <h2 id="q-h" className="big" tabIndex={-1}>
          {question.ask[lang]}
        </h2>
        <div className="picks">
          {question.options.map((option, i) => (
            <button
              key={option.label.en}
              type="button"
              aria-pressed={said && 'option' in said ? said.option === i : undefined}
              onClick={() => onAnswer({ option: i })}
            >
              <b>{option.label[lang]}</b>
              {i ? null : <small>{m.start_advised({ why: question.why[lang] })}</small>}
            </button>
          ))}
        </div>
        <form
          className="sayf"
          onSubmit={(event) => {
            event.preventDefault();
            if (own.trim().length < 2) return;
            setOwn('');
            onAnswer({ text: own.trim() });
          }}
        >
          <input
            className="in-t"
            value={own}
            maxLength={300}
            autoComplete="off"
            aria-label={m.start_own()}
            placeholder={m.start_own()}
            onChange={(e) => setOwn(e.target.value)}
          />
          <button type="submit" className="btn" disabled={own.trim().length < 2}>
            {m.start_answer()}
          </button>
        </form>
        <div className="acts">
          {onBack ? (
            <button type="button" className="btn ghost" onClick={onBack}>
              {m.start_back()}
            </button>
          ) : null}
          <button type="button" className="btn ghost" onClick={() => onAnswer({ option: 0 })}>
            {m.start_choose()}
          </button>
          <button type="button" className="btn ghost" onClick={onSkip}>
            {m.start_skip()}
          </button>
          <span className="st-note">
            {m.start_count({ at: String(at + 1), total: String(sheet.questions.length) })}
          </span>
        </div>
      </section>
    </div>
  );
}
