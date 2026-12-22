import { useState } from 'react';
import type { SummaryResponse, SummarySettings } from '@pono/contracts';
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

/** The summary by e-mail (spec 036): off until the person chooses its days and hour. */
export function SummaryMoment({
  initial,
  format,
}: Readonly<{ initial: SummaryResponse; format: Intl.DateTimeFormat }>) {
  const [{ settings, nextAt }, setSaved] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [days, setDays] = useState<number[]>(settings?.days ?? []);
  const [hour, setHour] = useState(settings ? String(settings.hour) : '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(next: SummarySettings | null) {
    setSaving(true);
    setFailed(false);
    const response = await sendJson('PUT', '/v1/me/waiting/summary', next).catch(() => null);
    setSaving(false);
    if (!response?.ok) return setFailed(true);
    setSaved((await response.json()) as SummaryResponse);
    setEditing(false);
    if (!next) {
      setDays([]);
      setHour('');
    }
  }

  return (
    <div className="inbox-mail" aria-busy={saving}>
      <p className="summary-h">{m.summary_title()}</p>
      <p className="inbox-hint summary-note">
        {settings && nextAt
          ? m.summary_on({
              days: daysText(settings.days),
              hour: hourName(settings.hour),
              zone: zoneName(settings.timeZone),
              next: format.format(new Date(nextAt)),
            })
          : m.summary_off()}
      </p>
      {editing ? (
        <form
          className="sec-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (days.length && hour !== '')
              void save({ days, hour: Number(hour), timeZone: myTimeZone() });
          }}
        >
          <DaysField value={days} disabled={saving} onChange={setDays} />
          <HourField label={m.summary_hour()} value={hour} onChange={setHour} />
          <div className="acts">
            <button
              type="submit"
              className="btn pri"
              disabled={saving || !days.length || hour === ''}
            >
              {m.summary_save()}
            </button>
            <button type="button" className="btn ghost" onClick={() => setEditing(false)}>
              {m.autonomy_cancel()}
            </button>
          </div>
        </form>
      ) : (
        <div className="acts">
          <button type="button" className="btn" disabled={saving} onClick={() => setEditing(true)}>
            {settings ? m.summary_change() : m.summary_choose()}
          </button>
          {settings ? (
            <button
              type="button"
              className="btn ghost"
              disabled={saving}
              onClick={() => void save(null)}
            >
              {m.summary_stop()}
            </button>
          ) : null}
        </div>
      )}
      {failed ? (
        <p className="err" role="alert">
          {m.summary_error()}
        </p>
      ) : null}
    </div>
  );
}
