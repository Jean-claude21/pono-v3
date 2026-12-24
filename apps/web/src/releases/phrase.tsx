import type { Ref } from 'react';
import { MEASURE_PERIODS, type LoopSentence, type LoopsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

/** The words a loop and a goal share: a figure, a value, a period (specs 042, 043). */
export type Days = LoopSentence['days'];
export type Measure = LoopsResponse['measures'][number];

const GROUPS = [
  ['app', m.measures_group_app],
  ['audience', m.measures_group_audience],
  ['pono', m.measures_group_pono],
] as const;

/** The figure offered first: what the application tells of itself, when it does. */
export const firstOf = (measures: readonly Measure[]) =>
  GROUPS.flatMap(([source]) => measures.filter((x) => x.source === source))[0];

/** « 500 000 » or « 12,5 » as typed; null when nothing is, NaN when it is no number. */
export function numberOf(typed: string): number | null {
  const said = typed.trim().replace(/\s/g, '').replace(',', '.');
  return said === '' ? null : Number(said);
}

export function MeasureSelect({
  pick,
  label,
  measures,
  value,
  onChange,
}: Readonly<{
  pick: Ref<HTMLSelectElement>;
  label: string;
  measures: readonly Measure[];
  value: string;
  onChange: (id: string) => void;
}>) {
  const lang = getLocale();
  return (
    <select
      ref={pick}
      className="in-t"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {GROUPS.map(([source, title]) => {
        const some = measures.filter((x) => x.source === source);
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
  );
}

export function PeriodSelect({
  value,
  onChange,
}: Readonly<{ value: Days; onChange: (days: Days) => void }>) {
  return (
    <span className="loop-v">
      <span>{m.loops_over()}</span>
      <select
        className="in-t"
        aria-label={m.loops_period()}
        value={value}
        onChange={(event) => onChange(Number(event.target.value) as Days)}
      >
        {MEASURE_PERIODS.map((n) => (
          <option key={n} value={n}>
            {m.loops_days({ count: String(n) })}
          </option>
        ))}
      </select>
    </span>
  );
}

/** What an audience tool would give here, when none is chosen. */
export function MissingFigures({
  slug,
  missing,
}: Readonly<{ slug: string; missing: LoopsResponse['missing'] }>) {
  const lang = getLocale();
  if (!missing.length) return null;
  return (
    <p className="st-note">
      {m.loops_missing({ names: missing.map((x) => x.name[lang]).join(', ') })}{' '}
      <a className="lnk" href={`/projects/${slug}?tab=tools&view=tools`}>
        {m.loops_link_tool()}
      </a>
    </p>
  );
}
