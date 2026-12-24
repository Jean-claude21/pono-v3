import { useEffect, useRef, useState } from 'react';
import { Icon } from '@pono/design';
import {
  compares,
  LOOP_LEVELS,
  LOOP_TESTS,
  MAX_LOOP_ASK,
  MEASURE_PERIODS,
  phraseOf,
  readingOf,
  valueFits,
  type LoopSentence,
  type LoopsResponse,
} from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { loopProblem } from './labels.ts';

type Days = LoopSentence['days'];
type Measure = LoopsResponse['measures'][number];

const TEST: Record<LoopSentence['test'], () => string> = {
  below: m.loops_test_below,
  above: m.loops_test_above,
  falls: m.loops_test_falls,
  rises: m.loops_test_rises,
};
const LEVEL: Record<LoopSentence['level'], () => string> = {
  signal: m.loops_level_signal,
  propose: m.loops_level_propose,
  build: m.loops_level_build,
};
const GROUPS = [
  ['app', m.measures_group_app],
  ['audience', m.measures_group_audience],
  ['pono', m.measures_group_pono],
] as const;

function unitOf(test: LoopSentence['test'], { unit, currency }: Measure): string | null {
  if (compares(test) || unit === 'share') return '%';
  if (unit === 'money') return currency ?? 'EUR';
  return unit === 'seconds' ? m.loops_seconds() : null;
}

/** A sentence with holes: every word is chosen here, and read whole before it is kept (spec 042). */
export function LoopForm({
  slug,
  read,
  from,
  id,
  onCancel,
  onKept,
}: Readonly<{
  slug: string;
  read: LoopsResponse;
  from: Partial<LoopSentence>;
  /** The loop it replaces; null for a new one. */
  id: string | null;
  onCancel: () => void;
  onKept: (refused: { slug: string; code: string }[]) => Promise<void>;
}>) {
  const lang = getLocale();
  const first = GROUPS.flatMap(([source]) => read.measures.filter((x) => x.source === source))[0];
  const known = read.measures.some((x) => x.id === from.measure);
  const [measureId, setMeasure] = useState((known ? from.measure : first?.id) ?? '');
  const [test, setTest] = useState<LoopSentence['test']>(from.test ?? 'falls');
  const [value, setValue] = useState(from.value === undefined ? '' : String(from.value));
  const [days, setDays] = useState<Days>(from.days ?? MEASURE_PERIODS[0]);
  const [ask, setAsk] = useState(from.ask ?? '');
  const [level, setLevel] = useState<LoopSentence['level']>(from.level ?? 'propose');
  const [others, setOthers] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const start = useRef<HTMLSelectElement>(null);
  useEffect(() => start.current?.focus(), []);

  const measure = read.measures.find((x) => x.id === measureId);
  if (!measure) return null;
  const said = value.trim().replace(/\s/g, '').replace(',', '.');
  const amount = said === '' ? null : Number(said);
  const fits =
    amount !== null &&
    Number.isFinite(amount) &&
    amount >= 0 &&
    valueFits(test, amount, measure.unit);
  const wrong = amount !== null && !fits;
  const unit = unitOf(test, measure);
  const today = measure.days.find((d) => d.days === days);
  const sentence = fits
    ? phraseOf(
        { test, value: amount, days, level, ask: level === 'signal' ? '' : ask.trim() },
        measure,
      )[lang]
    : null;

  async function keep() {
    setBusy(true);
    setProblem(null);
    const response = await sendJson(
      id ? 'PUT' : 'POST',
      `/v1/projects/${slug}/loops${id ? `/${id}` : ''}`,
      {
        measure: measureId,
        test,
        value: amount,
        days,
        ask: level === 'signal' ? '' : ask,
        level,
        locale: lang,
        ...(id ? {} : { others }),
      },
    ).catch(() => null);
    const body = (await response?.json().catch(() => null)) as {
      refused?: { slug: string; code: string }[];
      error?: { code: string };
    } | null;
    if (response?.ok) return onKept(body?.refused ?? []);
    setBusy(false);
    setProblem(body?.error?.code ?? 'failed');
  }

  return (
    <form
      className="loop-f"
      aria-labelledby="loops-h"
      onSubmit={(event) => {
        event.preventDefault();
        if (sentence) void keep();
      }}
    >
      <div className="loop-s">
        <span>{m.loops_when()}</span>
        <select
          ref={start}
          className="in-t"
          aria-label={m.loops_measure()}
          value={measureId}
          onChange={(event) => setMeasure(event.target.value)}
        >
          {GROUPS.map(([source, title]) => {
            const some = read.measures.filter((x) => x.source === source);
            return some.length ? (
              <optgroup key={source} label={title()}>
                {some.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name[lang]}
                  </option>
                ))}
              </optgroup>
            ) : null;
          })}
        </select>
        <select
          className="in-t"
          aria-label={m.loops_test()}
          value={test}
          onChange={(event) => setTest(event.target.value as LoopSentence['test'])}
        >
          {LOOP_TESTS.map((one) => (
            <option key={one} value={one}>
              {TEST[one]()}
            </option>
          ))}
        </select>
        <span className="loop-v">
          <input
            className="in-t num"
            inputMode="decimal"
            autoComplete="off"
            aria-label={unit ? `${m.loops_value()} (${unit})` : m.loops_value()}
            aria-invalid={wrong}
            aria-describedby="loop-today"
            value={value}
            maxLength={13}
            onChange={(event) => setValue(event.target.value)}
          />
          {unit ? <span aria-hidden="true">{unit}</span> : null}
        </span>
        <span className="loop-v">
          <span>{m.loops_over()}</span>
          <select
            className="in-t"
            aria-label={m.loops_period()}
            value={days}
            onChange={(event) => setDays(Number(event.target.value) as Days)}
          >
            {MEASURE_PERIODS.map((n) => (
              <option key={n} value={n}>
                {m.loops_days({ count: String(n) })}
              </option>
            ))}
          </select>
        </span>
      </div>
      <p id="loop-today" className={wrong ? 'st-note loop-wrong' : 'st-note'}>
        {wrong
          ? m.loops_value_wrong()
          : m.loops_today({
              figure: readingOf(measure, today?.now ?? null, today?.before ?? null)[lang],
            })}
      </p>
      {read.missing.length ? (
        <p className="st-note">
          {m.loops_missing({ names: read.missing.map((x) => x.name[lang]).join(', ') })}{' '}
          <a className="lnk" href={`/projects/${slug}?tab=tools&view=tools`}>
            {m.loops_link_tool()}
          </a>
        </p>
      ) : null}

      <fieldset className="auto-f">
        <legend>{m.loops_level()}</legend>
        {LOOP_LEVELS.map((one) => (
          <label key={one} className="auto-level">
            <input
              type="radio"
              name="loop-level"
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
          <label htmlFor="loop-ask">{m.loops_ask()}</label>
          <textarea
            id="loop-ask"
            className="in-ta"
            rows={3}
            value={ask}
            maxLength={MAX_LOOP_ASK}
            placeholder={m.loops_ask_example()}
            aria-describedby="loop-ask-help"
            onChange={(event) => setAsk(event.target.value)}
          />
          <p id="loop-ask-help" className="st-note">
            {m.loops_ask_help()}
          </p>
        </div>
      )}

      {id || !read.others.length ? null : (
        <fieldset className="auto-f">
          <legend>{m.loops_also()}</legend>
          <div className="loop-o">
            {read.others.map((other) => (
              <label key={other.slug} className="terms">
                <input
                  type="checkbox"
                  checked={others.includes(other.slug)}
                  onChange={(event) =>
                    setOthers(
                      event.target.checked
                        ? [...others, other.slug]
                        : others.filter((o) => o !== other.slug),
                    )
                  }
                />
                <span>{other.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {sentence ? (
        <div className="loop-r">
          <h3 className="sub-h">{m.loops_reads()}</h3>
          <p>{sentence}</p>
        </div>
      ) : null}
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{loopProblem(problem)}</span>
        </p>
      ) : null}
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy || !sentence}>
          {busy ? m.loops_saving() : id ? m.loops_save() : m.loops_keep()}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>
          {m.loops_cancel()}
        </button>
      </div>
    </form>
  );
}
