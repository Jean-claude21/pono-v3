import { useState } from 'react';
import { Icon } from '@pono/design';
import type { GoalsResponse } from '@pono/contracts';
import { longDay } from '@/board/labels.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { goalProblem } from '@/releases/labels.ts';
import { Fold } from '@/shell/Fold.tsx';
import { send } from '@/tools/useTools.ts';
import type { Goal } from './Goals.tsx';
import { stageOf, type Stage } from './stage.ts';

type Attempt = Goal['attempts'][number];
type Box = [x: number, y: number, w: number, h: number];

/** The two shapes of the same drawing: across a page, and down a phone. */
const SHAPES = {
  wide: {
    view: '0 0 1000 226',
    boxes: {
      look: [4, 62, 140, 58],
      choose: [184, 62, 160, 58],
      build: [400, 62, 112, 58],
      check: [542, 62, 112, 58],
      yes: [710, 62, 124, 58],
      measure: [868, 62, 128, 58],
    } satisfies Record<Stage, Box>,
    inner: [384, 14, 286, 138] satisfies Box,
    alone: [527, 38],
    again: [500, 216],
    arrows: [
      'M144 91H182',
      'M344 91H398',
      'M512 84H540',
      'M598 120V136H456V122',
      'M654 91H708',
      'M834 91H866',
      'M932 120V196H74V122',
    ],
  },
  tall: {
    view: '0 0 340 520',
    boxes: {
      look: [70, 4, 190, 56],
      choose: [70, 88, 190, 56],
      build: [52, 208, 100, 60],
      check: [178, 208, 100, 60],
      yes: [70, 346, 190, 56],
      measure: [70, 430, 190, 56],
    } satisfies Record<Stage, Box>,
    inner: [40, 168, 250, 150] satisfies Box,
    // Under the two boxes: the arrow that comes in crosses the top.
    alone: [165, 310],
    again: [165, 510],
    arrows: [
      'M165 60V86',
      'M102 144V206',
      'M152 238H176',
      'M228 268V294H102V270',
      'M165 318V344',
      'M165 402V428',
      'M260 458H322V32H262',
    ],
  },
} as const;

function Drawing({
  shape,
  at,
  label,
}: Readonly<{ shape: 'wide' | 'tall'; at: Stage; label: string }>) {
  const { view, boxes, inner, alone, again, arrows } = SHAPES[shape];
  const said: Record<Stage, [string, string]> = {
    look: [m.loop_look(), m.loop_look_what()],
    choose: [m.loop_choose(), m.loop_choose_what()],
    build: [m.loop_build(), m.loop_build_what()],
    check: [m.loop_check(), m.loop_check_what()],
    yes: [m.loop_yes(), m.loop_yes_what()],
    measure: [m.loop_measure(), m.loop_measure_what()],
  };
  const head = `loop-head-${shape}`;
  return (
    <svg className={`turn ${shape}`} viewBox={view} role="img" aria-label={label}>
      <defs>
        <marker
          id={head}
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path className="hd" d="M0 0L8 4L0 8z" />
        </marker>
      </defs>
      <rect className="inner" x={inner[0]} y={inner[1]} width={inner[2]} height={inner[3]} rx={8} />
      <text x={alone[0]} y={alone[1]} textAnchor="middle">
        {m.loop_alone()}
      </text>
      {(Object.keys(boxes) as Stage[]).map((stage) => {
        const [x, y, w, h] = boxes[stage];
        // Building and checking go back and forth: one step for the person.
        const now = stage === at || (at === 'build' && stage === 'check');
        return (
          <g key={stage} className={now ? 'now' : undefined}>
            <rect className="bx" x={x} y={y} width={w} height={h} rx={7} />
            <text className="t" x={x + w / 2} y={y + h / 2 - 3} textAnchor="middle">
              {said[stage][0]}
            </text>
            <text x={x + w / 2} y={y + h / 2 + 15} textAnchor="middle">
              {said[stage][1]}
            </text>
          </g>
        );
      })}
      {arrows.map((d) => (
        <path key={d} className="ar" d={d} markerEnd={`url(#${head})`} />
      ))}
      <text x={again[0]} y={again[1]} textAnchor="middle">
        {m.loop_again()}
      </text>
    </svg>
  );
}

const STAGE: Record<Stage, () => string> = {
  look: m.loop_look,
  choose: m.loop_choose,
  build: m.loop_build,
  check: m.loop_check,
  yes: m.loop_yes,
  measure: m.loop_measure,
};

/** How Pono turns until the goal, where it is now, and when it stops (specs 071, 074). */
export function GoalLoop({ goal }: Readonly<{ goal: Goal }>) {
  const at = stageOf(goal);
  const turn = {
    number: String(Math.min(Math.max(goal.attempts.length, 1), goal.tries)),
    most: String(goal.tries),
  };
  const label = m.loop_label({ step: STAGE[at]() });
  return (
    <section className="box" aria-labelledby="turn-h">
      <header className="box-h">
        <h2 id="turn-h">{m.loop_title()}</h2>
        <span className="sp" />
        <span className="st-note">{m.loop_turn(turn)}</span>
        <Fold id="goal.turn" title={m.loop_title()} />
      </header>
      <div className="box-b stack turn-b">
        <Drawing shape="wide" at={at} label={label} />
        <Drawing shape="tall" at={at} label={label} />
        <dl className="turn-r">
          <div>
            <dt>{m.loop_rule_read()}</dt>
            <dd>{m.loop_rule_read_how()}</dd>
          </div>
          <div>
            <dt>{m.loop_measure()}</dt>
            <dd>
              {goal.least && goal.days < 30
                ? m.loop_rule_days_least({ days: String(goal.days) })
                : m.loop_rule_days({ days: String(goal.days) })}
            </dd>
          </div>
          <div>
            <dt>{m.loop_rule_stop()}</dt>
            <dd>
              {m.loop_rule_stop_when({ tries: String(goal.tries), date: longDay(goal.until) })}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

const GUARD = {
  ok: { tone: 'state ok', label: m.guard_ok },
  broken: { tone: 'state bad', label: m.guard_broken },
  unknown: { tone: 'state idle', label: m.guard_unknown },
} as const;

/** What an improvement must not cost (spec 074). */
export function Guards({ goal }: Readonly<{ goal: Goal }>) {
  const lang = getLocale();
  if (!goal.guards.length && !goal.least) return null;
  const { least } = goal;
  const few = least !== null && (least.seen === null || least.seen < least.value);
  return (
    <section className="box" aria-labelledby="guards-h">
      <header className="box-h">
        <h2 id="guards-h">{m.guards_title()}</h2>
        <span className="sp" />
        <Fold id="goal.guards" title={m.guards_title()} />
      </header>
      <ul className="ll guards">
        {goal.guards.map((guard) => (
          <li key={`${guard.measure} ${guard.says.en}`}>
            <div>
              <b>{guard.says[lang]}</b>
              <small>{m.guard_now({ value: guard.now[lang] })}</small>
            </div>
            <span className={GUARD[guard.state].tone}>
              <i aria-hidden="true" />
              {GUARD[guard.state].label()}
            </span>
          </li>
        ))}
        {least ? (
          <li>
            <div>
              <b>{m.least_title({ value: String(least.value), name: least.name[lang] })}</b>
              <small>
                {m.guard_now({
                  value: least.seen === null ? m.guard_unknown() : String(least.seen),
                })}
              </small>
            </div>
            <span className={few ? 'state wait' : 'state ok'}>
              <i aria-hidden="true" />
              {few ? m.least_few() : m.least_enough()}
            </span>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

const TRY = {
  better: { tone: 'state ok', label: m.try_better },
  same: { tone: 'state idle', label: m.try_same },
  worse: { tone: 'state bad', label: m.try_worse },
  small: { tone: 'state idle', label: m.try_small },
} as const;

/** What a change gave, in a word: the person's own says more than the figure's. */
export function TryState({ one }: Readonly<{ one: Attempt }>) {
  const { tone, label } = one.asks
    ? { tone: 'state wait', label: m.try_asks }
    : one.choice === 'undone'
      ? { tone: 'state idle', label: m.try_undone }
      : one.choice === 'kept'
        ? { tone: 'state ok', label: m.try_kept }
        : one.verdict
          ? TRY[one.verdict]
          : { tone: 'state run', label: m.try_reading };
  if (!one.asks && !one.choice && !one.verdict && !one.onlineAt) return null;
  return (
    <span className={tone}>
      <i aria-hidden="true" />
      {label()}
    </span>
  );
}

/** What else is known of a change: the guard it broke, and how it is being taken back. */
export function TryNote({ slug, one }: Readonly<{ slug: string; one: Attempt }>) {
  const lang = getLocale();
  return (
    <>
      {one.guard ? (
        <p>
          {m.try_guard({
            guard: one.guard.says[lang],
            before: one.guard.before[lang],
            now: one.guard.now[lang],
          })}
        </p>
      ) : null}
      {one.undo ? (
        <p>
          {one.undo.wentBack ? `${m.try_went_back()} ` : null}
          {one.undo.spec ? (
            <a className="lnk" href={`/projects/${slug}/specs/${one.undo.spec.id}`}>
              {m.try_undo_spec({ number: one.undo.spec.number })}
            </a>
          ) : null}
        </p>
      ) : null}
    </>
  );
}

/** A change made something worse: the person keeps it or takes it back (spec 074, C4, C5, C7). */
export function TryChoice({
  slug,
  goal,
  load,
}: Readonly<{ slug: string; goal: Goal; load: () => Promise<void> }>) {
  const lang = getLocale();
  const [busy, setBusy] = useState<'keep' | 'undo' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const one = goal.attempts.find((a) => a.asks);
  if (!one) return null;
  const choose = async (choice: 'keep' | 'undo') => {
    setBusy(choice);
    setProblem(null);
    const refused = await send('POST', `/v1/projects/${slug}/goals/${goal.id}/choice`, { choice });
    setProblem(refused);
    await load();
    setBusy(null);
  };
  return (
    <div className="stack choice">
      <h3>{m.choice_title({ title: one.title })}</h3>
      {one.guard ? (
        <p className="msg">
          {m.try_guard({
            guard: one.guard.says[lang],
            before: one.guard.before[lang],
            now: one.guard.now[lang],
          })}
        </p>
      ) : (
        <p className="msg">
          {m.choice_worse({ before: one.before[lang], after: one.after[lang] })}
        </p>
      )}
      <p className="msg">{m.choice_why()}</p>
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>
            {goalProblem(problem)}{' '}
            {problem === 'agent_not_connected' ? (
              <a href="/connections?tab=agents">{m.goals_link_agent()}</a>
            ) : null}
          </span>
        </p>
      ) : null}
      <div className="acts">
        <button
          type="button"
          className="btn pri"
          disabled={busy !== null}
          onClick={() => void choose('undo')}
        >
          {busy === 'undo' ? m.choice_undoing() : m.choice_undo()}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy !== null}
          onClick={() => void choose('keep')}
        >
          {m.choice_keep()}
        </button>
      </div>
    </div>
  );
}

export const runningGoal = (read: GoalsResponse | null): Goal | null =>
  read?.goals.find((g) => !g.outcome) ?? null;
