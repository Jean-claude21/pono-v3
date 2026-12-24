import { useEffect, useRef, useState } from 'react';
import { Icon } from '@pono/design';
import {
  goalPhrase,
  LOOP_LEVELS,
  MAX_GOAL_TRIES,
  MAX_LOOP_ASK,
  MEASURE_PERIODS,
  readingOf,
  targetFits,
  type GoalSentence,
  type GoalsResponse,
} from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { send } from '@/tools/useTools.ts';
import { goalProblem } from '@/releases/labels.ts';
import {
  firstOf,
  MeasureSelect,
  MissingFigures,
  numberOf,
  PeriodSelect,
  type Days,
} from './phrase.tsx';

const LEVEL: Record<GoalSentence['level'], () => string> = {
  signal: m.goals_level_signal,
  propose: m.goals_level_propose,
  build: m.loops_level_build,
};

const dayText = (day: Date) => {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
};

/** The day after today, where the person is: a goal ends later than the day it starts. */
export function tomorrow(): string {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  return dayText(day);
}

function TriesSelect({
  id,
  label,
  value,
  onChange,
}: Readonly<{ id?: string; label?: string; value: number; onChange: (tries: number) => void }>) {
  return (
    <select
      id={id}
      className="sel"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {Array.from({ length: MAX_GOAL_TRIES }, (_, i) => i + 1).map((n) => (
        <option key={n} value={n}>
          {label ? (n === 1 ? m.goals_one_try() : m.goals_tries_n({ count: String(n) })) : n}
        </option>
      ))}
    </select>
  );
}

/** The two ways a goal stops, chosen before it starts and moved while it runs. */
export function StopFields({
  tries,
  until,
  onTries,
  onUntil,
}: Readonly<{
  /** Null when it only follows: there is no try. */
  tries: number | null;
  until: string;
  onTries: (tries: number) => void;
  onUntil: (day: string) => void;
}>) {
  return (
    <div className="goal-x">
      {tries === null ? null : (
        <div className="field">
          <label htmlFor="goal-tries">{m.goals_tries()}</label>
          <TriesSelect id="goal-tries" value={tries} onChange={onTries} />
        </div>
      )}
      <div className="field">
        <label htmlFor="goal-until">{m.goals_until()}</label>
        <input
          id="goal-until"
          className="in-t"
          type="date"
          required
          min={tomorrow()}
          value={until}
          onChange={(event) => onUntil(event.target.value)}
        />
      </div>
    </div>
  );
}

/** The day proposed: time for every try to be read, a month at least. */
export function dayAfter(tries: number, days: number): string {
  const day = new Date();
  day.setDate(day.getDate() + Math.min(360, Math.max(30, (tries + 1) * days)));
  return dayText(day);
}

/** « I want this figure to reach… »: a sentence to fill; what is rarely changed is folded (specs 043, 054). */
export function GoalForm({
  slug,
  read,
  from,
  onKept,
}: Readonly<{
  slug: string;
  read: GoalsResponse;
  /** The goal it starts again from: same figure, same settings, another value. */
  from: GoalsResponse['goals'][number] | null;
  onKept: () => Promise<void>;
}>) {
  const lang = getLocale();
  const [measureId, setMeasure] = useState(from?.measure ?? firstOf(read.measures)?.id ?? '');
  const [value, setValue] = useState('');
  const [days, setDays] = useState<Days>(from?.days ?? MEASURE_PERIODS[0]);
  const [tries, setTries] = useState(from?.tries ?? 3);
  /** Null until the person chooses one: the day proposed follows the tries. */
  const [chosen, setUntil] = useState<string | null>(null);
  const [ask, setAsk] = useState(from?.ask ?? '');
  const [level, setLevel] = useState<GoalSentence['level']>(from?.level ?? 'propose');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const amount = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // The rest is filled already: the value is what is left to say.
    if (from) amount.current?.focus();
  }, [from]);

  const measure = read.measures.find((x) => x.id === measureId);
  if (!measure) return <p className="msg">{m.improve_no_figure()}</p>;
  const until = chosen ?? dayAfter(level === 'signal' ? 0 : tries, days);
  const target = numberOf(value);
  const fits = target !== null && target >= 0 && targetFits(measure, target);
  const unit =
    measure.unit === 'share'
      ? '%'
      : measure.unit === 'money'
        ? (measure.currency ?? 'EUR')
        : measure.unit === 'seconds'
          ? m.loops_seconds()
          : null;
  const today = measure.days.find((d) => d.days === days);
  const goal = {
    target: target ?? 0,
    days,
    tries,
    until,
    level,
    ask: level === 'signal' ? '' : ask.trim(),
  };
  const sentence = fits && until ? goalPhrase(goal, measure)[lang] : null;

  async function keep() {
    setBusy(true);
    const refused = await send('POST', `/v1/projects/${slug}/goals`, {
      ...goal,
      measure: measureId,
      locale: lang,
    });
    if (!refused) return onKept();
    setBusy(false);
    setProblem(refused);
  }

  return (
    <form
      className="loop-f"
      aria-labelledby="goal-new-h"
      onSubmit={(event) => {
        event.preventDefault();
        if (sentence) void keep();
        else amount.current?.focus();
      }}
    >
      <div className="wish">
        <span>{m.goals_want()}</span>
        <MeasureSelect
          label={m.goals_measure()}
          measures={read.measures}
          value={measureId}
          onChange={setMeasure}
        />
        <span className="loop-v">
          <span>{measure.better === 'up' ? m.goals_reach() : m.goals_down()}</span>
          <input
            ref={amount}
            className="in-t num"
            inputMode="decimal"
            autoComplete="off"
            aria-label={unit ? `${m.goals_target()} (${unit})` : m.goals_target()}
            aria-invalid={target !== null && !fits}
            aria-describedby="goal-today"
            value={value}
            maxLength={13}
            onChange={(event) => setValue(event.target.value)}
          />
          {unit ? <span aria-hidden="true">{unit}</span> : null}
        </span>
        <PeriodSelect value={days} onChange={setDays} />
        {level === 'signal' ? null : (
          <span className="loop-v">
            <span>{m.goals_in()}</span>
            <TriesSelect label={m.goals_tries()} value={tries} onChange={setTries} />
            <span>{m.goals_most()}</span>
          </span>
        )}
        <span className="loop-v">
          <span>{m.goals_by()}</span>
          <input
            className="in-t day"
            type="date"
            required
            aria-label={m.goals_until()}
            min={tomorrow()}
            value={until}
            onChange={(event) => setUntil(event.target.value)}
          />
        </span>
      </div>
      <p id="goal-today" className={target !== null && !fits ? 'st-note loop-wrong' : 'st-note'}>
        {target !== null && !fits
          ? m.goals_problem_target()
          : m.loops_today({
              figure: readingOf(measure, today?.now ?? null, today?.before ?? null)[lang],
            })}
      </p>
      <MissingFigures slug={slug} missing={read.missing} />

      <details className="goal-more">
        <summary>{m.goals_more()}</summary>
        <div className="loop-f">
          <fieldset className="auto-f">
            <legend>{m.loops_level()}</legend>
            {LOOP_LEVELS.map((one) => (
              <label key={one} className="auto-level">
                <input
                  type="radio"
                  name="goal-level"
                  checked={level === one}
                  onChange={() => setLevel(one)}
                />
                <span>{LEVEL[one]()}</span>
              </label>
            ))}
            {level === 'build' ? (
              <p className="st-note">
                <a className="lnk" href={`/projects/${slug}?tab=settings#autonomy`}>
                  {m.loops_windows()}
                </a>
              </p>
            ) : null}
          </fieldset>
          {level === 'signal' ? null : (
            <div className="field">
              <label htmlFor="goal-ask">{m.goals_ask()}</label>
              <textarea
                id="goal-ask"
                className="in-ta"
                rows={3}
                value={ask}
                maxLength={MAX_LOOP_ASK}
                placeholder={m.goals_ask_example()}
                onChange={(event) => setAsk(event.target.value)}
              />
            </div>
          )}
        </div>
      </details>

      {sentence ? (
        <div className="loop-r">
          <h3 className="sub-h">{m.goals_reads()}</h3>
          <p>{sentence}</p>
        </div>
      ) : null}
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{goalProblem(problem)}</span>
        </p>
      ) : null}
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy}>
          {busy ? m.loops_saving() : m.goals_keep()}
        </button>
      </div>
    </form>
  );
}
