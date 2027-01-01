import { MEASURE_PERIODS, type GoalsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { figure } from './figures.ts';
import { waitText, type Goal } from './Goals.tsx';

const WIDE = 520;
const HIGH = 190;
const EDGE = { left: 14, right: 62, top: 22, bottom: 30 };

/** The figure at the start, after each try and now, and the line it has to reach. */
/** The goal in one line: what moves, how far, over how many days. */
export function goalTitle(read: GoalsResponse, goal: Goal): string | null {
  const unit = read.measures.find((one) => one.id === goal.measure);
  if (!unit) return null;
  const lang = getLocale();
  const title = { name: unit.name[lang], aim: goal.aim[lang], days: String(goal.days) };
  return unit.better === 'down' ? m.goals_title_down(title) : m.goals_title_up(title);
}

function Curve({ goal, unit }: Readonly<{ goal: Goal; unit: GoalsResponse['measures'][number] }>) {
  const lang = getLocale();
  const { start, tries, now, aim } = goal.curve;
  const points = [
    { label: m.goal_chart_start(), value: start },
    ...tries.map((one) => ({
      label: m.goal_chart_try({ number: String(one.number) }),
      value: one.value,
    })),
    { label: m.goals_now(), value: now },
  ].flatMap(({ label, value }) => (value === null ? [] : [{ label, value }]));
  if (points.length < 2) return null;
  const all = [...points.map((p) => p.value), aim];
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const span = high - low || 1;
  const x = (i: number) =>
    EDGE.left + (i * (WIDE - EDGE.left - EDGE.right)) / Math.max(points.length - 1, 1);
  const y = (value: number) =>
    HIGH - EDGE.bottom - ((value - low) / span) * (HIGH - EDGE.top - EDGE.bottom);
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
  const said = (value: number) => figure(value, unit, lang) ?? '–';
  const floor = HIGH - EDGE.bottom;
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${WIDE} ${HIGH}`}
      role="img"
      aria-label={m.goal_chart({
        values: points.map((p) => `${p.label} ${said(p.value)}`).join(', '),
        aim: goal.aim[lang],
      })}
    >
      <line className="aim-l" x1={EDGE.left} x2={WIDE - EDGE.right} y1={y(aim)} y2={y(aim)} />
      <text x={WIDE - EDGE.right + 8} y={y(aim) + 4} className="n">
        {goal.aim[lang]}
      </text>
      <polygon
        className="area"
        points={`${x(0)},${floor} ${line} ${x(points.length - 1)},${floor}`}
      />
      <polyline className="line" points={line} />
      {points.map((p, i) => {
        const end = i === points.length - 1;
        // The last value under its point when the goal's line passes just above it.
        const under = Math.abs(y(p.value) - y(aim)) < 26;
        // The first value starts at its point: lifted over a line that climbs across its words.
        const next = points[1]!.value;
        const lift =
          i === 0 ? Math.min(Math.max(((y(p.value) - y(next)) / (x(1) - x(0))) * 40, 0), 40) : 0;
        // A value the line falls to is written on its free side.
        const falls =
          i > 0 && points[i - 1]!.value > p.value && (points[i + 1]?.value ?? p.value) <= p.value;
        return (
          <g key={p.label}>
            <circle cx={x(i)} cy={y(p.value)} r={4} className={end ? 'last' : undefined} />
            <text
              className="n"
              x={x(i)}
              y={y(p.value) + (under ? 20 : -10 - lift)}
              textAnchor={i === 0 || falls ? 'start' : 'middle'}
            >
              {said(p.value)}
            </text>
            <text x={x(i)} y={HIGH - 8} textAnchor={i === 0 ? 'start' : 'middle'}>
              {p.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** What the project aims at, where it stands, and what happens next (071): the first thing read. */
export function GoalHead({ read }: Readonly<{ read: GoalsResponse | null }>) {
  const lang = getLocale();
  const goal = read?.goals.find((g) => !g.outcome);
  const unit = read?.measures.find((one) => one.id === goal?.measure);
  if (!read || !goal || !unit) return null;
  const { start, now } = goal.curve;
  const words = { now: goal.now[lang], start: goal.start[lang] };
  return (
    <section className="box aim" aria-labelledby="aim-h">
      <div>
        <h2 id="aim-h">{goalTitle(read, goal)}</h2>
        <p className="say">
          {now === null
            ? m.goal_unread_now()
            : start === null || start === now
              ? m.goal_same_now(words)
              : now > start
                ? m.goal_reached_now(words)
                : m.goal_down_now(words)}{' '}
          {m.goal_other_reasons({ days: String(goal.days || MEASURE_PERIODS[0]) })}
        </p>
        <p className="say">{waitText(goal, read.nextReadAt)}</p>
      </div>
      <Curve goal={goal} unit={unit} />
    </section>
  );
}
