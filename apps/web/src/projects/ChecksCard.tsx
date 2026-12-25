import { Fragment, useEffect, useState } from 'react';
import { Icon } from '@pono/design';
import type { StepLevel, StepsChange, StepsResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { CHECK_NAME } from '@/specs/Steps.tsx';
import { LoadTrial } from './LoadTrial.tsx';

const MODEL: Record<string, { name: () => string; note: () => string }> = {
  quick: { name: m.check_model_quick, note: m.check_model_quick_note },
  site: { name: m.check_model_site, note: m.check_model_site_note },
  app: { name: m.check_model_app, note: m.check_model_app_note },
  critical: { name: m.check_model_critical, note: m.check_model_critical_note },
};
const NOTE: Record<string, () => string> = {
  tests: m.check_tests_note,
  look: m.check_look_note,
  safety: m.check_safety_note,
  second: m.check_second_note,
  load: m.check_load_note,
};
const LEVELS: { id: StepLevel; name: () => string; note: () => string }[] = [
  { id: 'off', name: m.check_off, note: m.check_off_note },
  { id: 'warn', name: m.check_warn, note: m.check_warn_note },
  { id: 'block', name: m.check_block, note: m.check_block_note },
];

/** The load runs on the test release, after the « yes »: its levels say when, not who waits. */
const LOAD_LEVEL: Record<StepLevel, () => string> = {
  off: m.check_load_off,
  warn: m.check_load_warn,
  block: m.check_load_block,
};

/**
 * How far each check goes before the person decides (spec 050): off, warns or blocks. Saved at
 * once; a model sets them all. None of them ever stops the person.
 */
export function ChecksCard({ slug }: Readonly<{ slug: string }>) {
  const path = `/v1/projects/${slug}/steps`;
  const [read, setRead] = useState<StepsResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(path, { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<StepsResponse>) : null))
      .catch(() => null)
      .then((next) => {
        if (alive && next) setRead(next);
      });
    return () => {
      alive = false;
    };
  }, [path]);

  async function save(change: StepsChange) {
    // Never disabled while saving: the keyboard would lose its place.
    if (saving) return;
    setSaving(true);
    setProblem(null);
    const response = await sendJson('PUT', path, change).catch(() => null);
    const said = (await response?.json().catch(() => null)) as
      (StepsResponse & { error?: { code?: string } }) | null;
    setSaving(false);
    if (response?.ok && said) return setRead(said);
    setProblem(
      said?.error?.code === 'checks_not_written' ? m.check_not_written() : m.autonomy_error(),
    );
  }

  if (!read) return null;
  const { steps, model, models, ownChecks } = read;
  return (
    <section id="checks" className="box" aria-labelledby="checks-h">
      <header className="box-h">
        <h2 id="checks-h">{m.check_title()}</h2>
      </header>
      <div className="box-b auto-b" aria-busy={saving}>
        <p className="msg">{m.check_intro()}</p>
        <div className="auto-f">
          <label className="auto-h" htmlFor="checks-model">
            {m.check_model()}
          </label>
          <select
            id="checks-model"
            className="in-t"
            value={model ?? ''}
            aria-describedby="checks-model-note"
            onChange={(event) => void save({ model: event.target.value })}
          >
            {model ? null : <option value="">{m.check_model_own()}</option>}
            {models.map(({ id }) => (
              <option key={id} value={id}>
                {MODEL[id]?.name() ?? id}
              </option>
            ))}
          </select>
          <p id="checks-model-note" className="st-note">
            {model ? MODEL[model]?.note() : m.check_model_own_note()}
          </p>
        </div>
        {steps.map(({ id, level }) => (
          <Fragment key={id}>
            <fieldset className="auto-f lv-f">
              <legend>{CHECK_NAME[id]?.() ?? id}</legend>
              <p className="st-note">
                {id === 'tests' && ownChecks ? m.check_tests_own_note() : NOTE[id]?.()}
              </p>
              <div className="seg lv-seg">
                {LEVELS.map((choice) => (
                  <label key={choice.id}>
                    <input
                      type="radio"
                      name={`check-${id}`}
                      checked={level === choice.id}
                      onChange={() => void save({ levels: { [id]: choice.id } })}
                    />
                    <i className={`lv lv-${choice.id}`} aria-hidden="true" />
                    {choice.name()}
                  </label>
                ))}
              </div>
              <p className="st-note">
                {id === 'tests' && ownChecks
                  ? level === 'block'
                    ? m.check_tests_own_block()
                    : m.check_tests_own_warn()
                  : id === 'tests' && level === 'off'
                    ? m.check_tests_off_note()
                    : id === 'load'
                      ? LOAD_LEVEL[level]()
                      : LEVELS.find((l) => l.id === level)!.note()}
              </p>
            </fieldset>
            {id === 'load' ? <LoadTrial slug={slug} /> : null}
          </Fragment>
        ))}
        <p className="st-note">{m.check_always()}</p>
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{problem}</span>
          </p>
        ) : null}
      </div>
    </section>
  );
}
