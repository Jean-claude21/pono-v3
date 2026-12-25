import { useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import type { AutonomyResponse, AutonomySettings, AutonomyWindow } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import {
  DaysField,
  daysText,
  HourField,
  hourName,
  myTimeZone,
  zoneName,
} from '@/projects/moments.tsx';
import { dayAndHour } from '@/specs/labels.ts';

const LEVELS: { id: AutonomySettings['level']; label: () => string; note: () => string }[] = [
  { id: 'signal', label: m.autonomy_signal, note: m.autonomy_signal_note },
  { id: 'propose', label: m.autonomy_propose, note: m.autonomy_propose_note },
  { id: 'build', label: m.autonomy_build, note: m.autonomy_build_note },
  { id: 'test', label: m.autonomy_test, note: m.autonomy_test_note },
];
const ONLINE: { id: AutonomySettings['production']; label: () => string; note: () => string }[] = [
  { id: 'signal', label: m.autonomy_online_signal, note: m.autonomy_online_signal_note },
  { id: 'propose', label: m.autonomy_online_propose, note: m.autonomy_online_propose_note },
  { id: 'build', label: m.autonomy_online_build, note: m.autonomy_online_build_note },
];
function windowText({ days, from, to }: AutonomyWindow): string {
  const text = {
    days: daysText(days),
    from: hourName(from),
    to: hourName(to),
  };
  return to <= from ? m.autonomy_window_over(text) : m.autonomy_window(text);
}

/**
 * How far Pono goes without the person on this project (spec 035). Every change is saved at once;
 * nothing goes live without the person, and only the level `test` reaches staging by itself (057).
 */
export function AutonomyCard({ slug, on }: Readonly<{ slug: string; on: boolean }>) {
  const [read, setRead] = useState<AutonomyResponse | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [minutes, setMinutes] = useState('');
  const path = `/v1/projects/${slug}/autonomy`;

  const show = (next: AutonomyResponse) => {
    setRead(next);
    setMinutes(next.settings.weeklyMinutes === null ? '' : String(next.settings.weeklyMinutes));
  };
  // Again each time its tab opens: the factory and the chat change the same settings.
  useEffect(() => {
    if (!on) return;
    let alive = true;
    fetch(path, { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<AutonomyResponse>) : null))
      .catch(() => null)
      .then((next) => {
        // A budget begun and not saved is still there on the way back.
        if (alive && next) (read ? setRead : show)(next);
      });
    return () => {
      alive = false;
    };
  }, [path, on]);

  async function save(change: Partial<AutonomySettings>): Promise<boolean> {
    setSaving(true);
    setFailed(false);
    const response = await sendJson('PUT', path, change).catch(() => null);
    setSaving(false);
    if (!response?.ok) {
      setFailed(true);
      return false;
    }
    show((await response.json()) as AutonomyResponse);
    return true;
  }

  if (!read) return null;
  const { level, production, windows, weeklyMinutes, fallback, timeZone } = read.settings;
  const budget = minutes.trim() === '' ? null : Number(minutes);
  const wrong = budget !== null && !(Number.isInteger(budget) && budget >= 10 && budget <= 10080);

  function saveBudget(event: FormEvent) {
    event.preventDefault();
    if (!wrong) void save({ weeklyMinutes: budget });
  }

  return (
    <section id="autonomy" className="box" aria-labelledby="autonomy-h">
      <header className="box-h">
        <h2 id="autonomy-h">{m.autonomy_title()}</h2>
      </header>
      <div className="box-b auto-b" aria-busy={saving}>
        <p className="msg">
          {LEVELS.find((l) => l.id === level)!.note()}{' '}
          {ONLINE.find((l) => l.id === production)!.note()}{' '}
          {level !== 'build' && level !== 'test' && production !== 'build'
            ? null
            : read.nextStart
              ? new Date(read.nextStart) <= new Date()
                ? m.autonomy_open_now()
                : m.autonomy_next(dayAndHour(read.nextStart))
              : m.autonomy_no_window()}
        </p>

        <fieldset className="auto-f" disabled={saving}>
          <legend>{m.autonomy_level()}</legend>
          {LEVELS.map((choice) => (
            <label key={choice.id} className="auto-level">
              <input
                type="radio"
                name="autonomy-level"
                checked={level === choice.id}
                onChange={() => void save({ level: choice.id })}
              />
              <span>{choice.label()}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="auto-f" disabled={saving}>
          <legend>{m.autonomy_online()}</legend>
          {ONLINE.map((choice) => (
            <label key={choice.id} className="auto-level">
              <input
                type="radio"
                name="autonomy-online"
                checked={production === choice.id}
                onChange={() => void save({ production: choice.id })}
              />
              <span>{choice.label()}</span>
            </label>
          ))}
          <p className="st-note">
            {level === 'test' ? m.autonomy_yes_test_note() : m.autonomy_yes_note()}
          </p>
        </fieldset>

        <div className="auto-f" role="group" aria-labelledby="autonomy-windows">
          <h3 id="autonomy-windows">{m.autonomy_windows()}</h3>
          {windows.length ? (
            <ul className="sec-list">
              {windows.map((window, index) => (
                <li key={index} className="auto-window">
                  <span>{windowText(window)}</span>
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={saving}
                    aria-label={m.autonomy_remove_window({ window: windowText(window) })}
                    onClick={() => void save({ windows: windows.filter((_, n) => n !== index) })}
                  >
                    {m.autonomy_remove()}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="st-note">{m.autonomy_windows_empty()}</p>
          )}
          {windows.length ? (
            <p className="st-note">{m.autonomy_zone({ zone: zoneName(timeZone) })}</p>
          ) : null}
          {adding ? (
            <WindowForm
              busy={saving}
              onCancel={() => setAdding(false)}
              onAdd={async (window) => {
                if (await save({ windows: [...windows, window], timeZone: myTimeZone() }))
                  setAdding(false);
              }}
            />
          ) : windows.length < 10 ? (
            <button type="button" className="btn auto-add" onClick={() => setAdding(true)}>
              <Icon name="i-plus" />
              {m.autonomy_add_window()}
            </button>
          ) : null}
        </div>

        <form className="auto-f" onSubmit={saveBudget}>
          <label className="auto-h" htmlFor="autonomy-budget">
            {m.autonomy_budget()}
          </label>
          <div className="auto-budget">
            <input
              id="autonomy-budget"
              className="in-t num"
              type="text"
              inputMode="numeric"
              value={minutes}
              aria-invalid={wrong}
              aria-describedby="autonomy-budget-note"
              onChange={(event) => setMinutes(event.target.value)}
            />
            <span>{m.autonomy_minutes()}</span>
            {budget !== weeklyMinutes ? (
              <button type="submit" className="btn" disabled={saving || wrong}>
                {m.autonomy_save()}
              </button>
            ) : null}
          </div>
          <p id="autonomy-budget-note" className={wrong ? 'st-note auto-wrong' : 'st-note'}>
            {wrong ? m.autonomy_budget_wrong() : m.autonomy_used({ minutes: read.minutesUsed })}
          </p>
        </form>

        <div className="auto-f">
          <label className="terms" htmlFor="autonomy-fallback">
            <input
              id="autonomy-fallback"
              type="checkbox"
              checked={fallback}
              disabled={saving}
              onChange={(event) => void save({ fallback: event.target.checked })}
              aria-describedby="autonomy-fallback-note"
            />
            <span>{m.autonomy_fallback()}</span>
          </label>
          <p id="autonomy-fallback-note" className="st-note">
            {m.autonomy_fallback_note()}
          </p>
        </div>

        {failed ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{m.autonomy_error()}</span>
          </p>
        ) : null}
      </div>
    </section>
  );
}

function WindowForm({
  busy,
  onAdd,
  onCancel,
}: Readonly<{
  busy: boolean;
  onAdd: (window: AutonomyWindow) => Promise<void>;
  onCancel: () => void;
}>) {
  const [days, setDays] = useState<number[]>([]);
  // No hour is suggested: the person says both.
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const ready = days.length > 0 && from !== '' && to !== '';
  return (
    <form
      className="sec-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void onAdd({ days, from: Number(from), to: Number(to) });
      }}
    >
      <DaysField value={days} disabled={busy} onChange={setDays} />
      <div className="auto-hours">
        <HourField label={m.autonomy_from()} value={from} onChange={setFrom} />
        <HourField label={m.autonomy_to()} value={to} onChange={setTo} />
      </div>
      <p className="st-note">{m.autonomy_window_hint()}</p>
      <div className="acts">
        <button type="submit" className="btn pri" disabled={!ready || busy}>
          {m.autonomy_add()}
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>
          {m.autonomy_cancel()}
        </button>
      </div>
    </form>
  );
}
