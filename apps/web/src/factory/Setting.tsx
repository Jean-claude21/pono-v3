import type { ReactNode } from 'react';
import { BRANDS, Icon } from '@pono/design';
import { STEP_LEVELS, type AutonomySettings, type StepLevel } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { LoadTrial } from '@/projects/LoadTrial.tsx';
import { dayAndHour } from '@/specs/labels.ts';
import { inOrder, isSource, LEVEL_NAME, listening, STATIONS, type Agent } from './stations.ts';
import type { Factory, FactoryRead } from './useFactory.ts';

const CHECK_NOTE: Record<string, () => string> = {
  tests: m.check_tests_note,
  look: m.check_look_note,
  safety: m.check_safety_note,
  second: m.check_second_note,
  load: m.check_load_note,
};
const LEVEL_NOTE: Record<StepLevel, () => string> = {
  off: m.check_off_note,
  warn: m.check_warn_note,
  block: m.check_block_note,
};
/** The load runs on the test release, after the « yes »: its levels say when, not who waits. */
const LOAD_NOTE: Record<StepLevel, () => string> = {
  off: m.check_load_off,
  warn: m.check_load_warn,
  block: m.check_load_block,
};
/** A repository with checks of its own: Pono never changes them, only what follows a failure. */
const OWN_NOTE: Record<StepLevel, () => string> = {
  off: m.check_tests_own_warn,
  warn: m.check_tests_own_warn,
  block: m.check_tests_own_block,
};

type Level = AutonomySettings['level'];
const AUTONOMY: { id: Level; name: () => string; note: () => string }[] = [
  { id: 'signal', name: m.factory_level_signal, note: m.factory_level_signal_note },
  { id: 'propose', name: m.factory_level_propose, note: m.factory_level_propose_note },
  { id: 'build', name: m.factory_level_build, note: m.factory_level_build_note },
  { id: 'test', name: m.factory_level_test, note: m.factory_level_test_note },
];

function Choice({
  group,
  checked,
  mark,
  name,
  note,
  onPick,
}: Readonly<{
  group: string;
  checked: boolean;
  mark: string;
  name: string;
  note: string;
  onPick: () => void;
}>) {
  return (
    <label>
      <input type="radio" name={group} checked={checked} onChange={onPick} />
      <i className={mark} aria-hidden="true" />
      <span>
        <b>{name}</b>
        <small>{note}</small>
      </span>
    </label>
  );
}

/** What can be set at one station of the factory, and what it does. */
export function Setting({
  slug,
  id,
  name,
  read,
  agents,
  factory,
  onAgents,
}: Readonly<{
  slug: string;
  id: string;
  name: string;
  read: FactoryRead;
  agents: readonly Agent[];
  factory: Factory;
  onAgents: () => void;
}>) {
  const { settings, nextStart } = read.autonomy;
  const home = `/projects/${slug}`;
  const link = (href: string, said: string) => (
    <a className="lnk" href={href}>
      {said}
    </a>
  );
  const says = (note: string, rest?: ReactNode) => (
    <>
      <p className="msg">{note}</p>
      {rest}
    </>
  );

  const step = read.steps.steps.find((s) => s.id === id);
  if (step) {
    const own = id === 'tests' && read.steps.ownChecks;
    const notes = own ? OWN_NOTE : id === 'load' ? LOAD_NOTE : LEVEL_NOTE;
    return says(
      own ? m.check_tests_own_note() : (CHECK_NOTE[id]?.() ?? ''),
      <>
        <div className="lvs" role="radiogroup" aria-label={name}>
          {STEP_LEVELS.map((level) => (
            <Choice
              key={level}
              group={`station-${id}`}
              checked={step.level === level}
              mark={`lv lv-${level}`}
              name={LEVEL_NAME[level]()}
              note={notes[level]()}
              onPick={() => void factory.setSteps({ levels: { [id]: level } })}
            />
          ))}
        </div>
        {id === 'tests' && !own && step.level === 'off' ? (
          <p className="st-note">{m.check_tests_off_note()}</p>
        ) : null}
        {id === 'load' ? <LoadTrial slug={slug} /> : null}
      </>,
    );
  }

  if (isSource(id)) {
    const on = listening(read)[id];
    if (id === 'word') return says(STATIONS[id]!.note());
    if (id === 'issue' && !read.sources) return says(m.wakes_no_code());
    const toggle = () =>
      id === 'issue'
        ? factory.setIssues(!on)
        : id === 'crash'
          ? factory.setAutonomy({ production: on ? 'signal' : 'propose' })
          : factory.setAutonomy({ listens: { ...settings.listens, [id]: !on } });
    const note = on
      ? id === 'crash' && settings.production === 'build'
        ? m.factory_crash_build
        : id === 'issue'
          ? m.wakes_issues_note
          : STATIONS[id]!.note
      : { plan: m.factory_plan_cut, crash: m.factory_crash_cut, figure: m.factory_figure_cut }[
          id as 'plan' | 'crash' | 'figure'
        ];
    return says(
      (note ?? m.wakes_issues_note)(),
      <button
        type="button"
        role="switch"
        className="swl"
        aria-checked={on}
        aria-label={`${name}, ${m.factory_listens()}`}
        onClick={() => void toggle()}
      >
        <span className={on ? 'sw2 on' : 'sw2'} />
        {on ? m.factory_listens() : m.factory_cut()}
      </button>,
    );
  }

  if (id === 'yes_plan')
    return says(
      m.factory_yes_plan_note(),
      <>
        <div className="lvs" role="radiogroup" aria-label={name}>
          {AUTONOMY.filter((l) => l.id !== 'signal' || settings.level === 'signal').map((level) => (
            <Choice
              key={level.id}
              group="station-yes"
              checked={settings.level === level.id}
              mark="rd"
              name={level.name()}
              note={level.note()}
              onPick={() => void factory.setAutonomy({ level: level.id })}
            />
          ))}
        </div>
        {settings.level === 'test' ? <p className="st-note">{m.autonomy_yes_test_note()}</p> : null}
        <p className="st-note">
          {settings.level === 'build' || settings.level === 'test'
            ? nextStart
              ? new Date(nextStart) <= new Date()
                ? m.autonomy_open_now()
                : m.autonomy_next(dayAndHour(nextStart))
              : m.autonomy_no_window()
            : null}{' '}
          {link(`${home}?tab=settings#autonomy`, m.factory_level_more())}
        </p>
      </>,
    );

  if (id === 'build') {
    const order = inOrder(agents, settings.first);
    return says(
      order.length > 1 && settings.fallback ? m.factory_build_note() : m.factory_build_alone(),
      order.length ? (
        <>
          <ol className="ags">
            {order.map((agent, i) => (
              <li key={agent}>
                <Icon name={BRANDS[agent]!.icon} />
                <b>{BRANDS[agent]!.name}</b>
                <small>
                  {i === 0
                    ? m.factory_agent_first()
                    : settings.fallback
                      ? m.factory_agent_second()
                      : m.factory_agent_asked()}
                </small>
              </li>
            ))}
          </ol>
          {order.length > 1 ? (
            <button
              type="button"
              className="btn"
              onClick={() =>
                void factory
                  .setAutonomy({ first: order[1]! })
                  .then((kept) => (kept ? onAgents() : undefined))
              }
            >
              {m.factory_agent_swap()}
            </button>
          ) : (
            link('/connections?tab=agents', m.factory_agent_link())
          )}
        </>
      ) : (
        <a className="btn" href="/connections?tab=agents">
          {m.factory_agent_link()}
        </a>
      ),
    );
  }

  const more: Record<string, ReactNode> = {
    sort: link(`${home}?tab=tools&view=wakes`, m.factory_sort_open()),
    spec: link(`${home}?tab=specs`, m.factory_spec_open()),
    test: link(`${home}?tab=publish`, m.factory_publish_open()),
    online: link(`${home}?tab=publish`, m.factory_publish_open()),
    measure: link(`${home}?tab=improve`, m.factory_measure_open()),
  };
  return says(STATIONS[id]!.note(), more[id]);
}
