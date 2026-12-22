import { useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import type { AutonomyResponse, AutonomySettings, AutonomyWindow } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { dayAndHour } from '@/specs/labels.ts';

const LEVELS: { id: AutonomySettings['level']; label: () => string; note: () => string }[] = [
  { id: 'signal', label: m.autonomy_signal, note: m.autonomy_signal_note },
  { id: 'propose', label: m.autonomy_propose, note: m.autonomy_propose_note },
  { id: 'build', label: m.autonomy_build, note: m.autonomy_build_note },
];
const DAYS = [1, 2, 3, 4, 5, 6, 7];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
/** 5 January 2026 is a Monday: the names of days and hours come from the locale, never from here. */
const dayName = (day: number, weekday: 'short' | 'long') =>
  new Date(2026, 0, 4 + day).toLocaleDateString(getLocale(), { weekday });
const hourName = (hour: number) =>
  new Date(2026, 0, 5, hour).toLocaleTimeString(getLocale(), {
    hour: 'numeric',
    minute: '2-digit',
  });

function windowText({ days, from, to }: AutonomyWindow): string {
  const text = {
    days:
      days.length === 7 ? m.autonomy_every_day() : days.map((d) => dayName(d, 'short')).join(' '),
    from: hourName(from),
    to: hourName(to),
  };
  return to <= from ? m.autonomy_window_over(text) : m.autonomy_window(text);
}

/**
 * How far Pono goes without the person on this project (spec 035). Every change is saved at once;
 * whatever the level, only the person's « yes » reaches staging.
 */
export function AutonomyCard({ slug }: Readonly<{ slug: string }>) {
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
  useEffect(() => {
    let alive = true;
    fetch(path, { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<AutonomyResponse>) : null))
      .catch(() => null)
      .then((next) => {
        if (alive && next) show(next);
      });
    return () => {
      alive = false;
    };
  }, [path]);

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
  const { level, windows, weeklyMinutes, fallback, timeZone } = read.settings;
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
          {level !== 'build'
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
          <p className="st-note">{m.autonomy_yes_note()}</p>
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
            <p className="st-note">{m.autonomy_zone({ zone: timeZone.replaceAll('_', ' ') })}</p>
          ) : null}
          {adding ? (
            <WindowForm
              busy={saving}
              onCancel={() => setAdding(false)}
              onAdd={async (window) => {
                const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
                if (await save({ windows: [...windows, window], timeZone: zone })) setAdding(false);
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
  const hours = (
    <>
      <option value="" disabled>
        {m.autonomy_hour()}
      </option>
      {HOURS.map((hour) => (
        <option key={hour} value={hour}>
          {hourName(hour)}
        </option>
      ))}
    </>
  );
  return (
    <form
      className="sec-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void onAdd({ days, from: Number(from), to: Number(to) });
      }}
    >
      <fieldset className="auto-days" disabled={busy}>
        <legend className="field-l">{m.autonomy_days()}</legend>
        {DAYS.map((day) => (
          <label key={day} className="terms">
            <input
              type="checkbox"
              checked={days.includes(day)}
              onChange={(event) =>
                setDays(event.target.checked ? [...days, day] : days.filter((d) => d !== day))
              }
            />
            <span>{dayName(day, 'long')}</span>
          </label>
        ))}
      </fieldset>
      <div className="auto-hours">
        <label>
          <span className="field-l">{m.autonomy_from()}</span>
          <select className="in-t" value={from} onChange={(event) => setFrom(event.target.value)}>
            {hours}
          </select>
        </label>
        <label>
          <span className="field-l">{m.autonomy_to()}</span>
          <select className="in-t" value={to} onChange={(event) => setTo(event.target.value)}>
            {hours}
          </select>
        </label>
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
