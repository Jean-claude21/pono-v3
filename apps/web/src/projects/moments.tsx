import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
/** 5 January 2026 is a Monday: the names of days and hours come from the locale, never from here. */
const dayName = (day: number, weekday: 'short' | 'long') =>
  new Date(2026, 0, 4 + day).toLocaleDateString(getLocale(), { weekday });
export const hourName = (hour: number) =>
  new Date(2026, 0, 5, hour).toLocaleTimeString(getLocale(), {
    hour: 'numeric',
    minute: '2-digit',
  });
export const daysText = (days: readonly number[]) =>
  days.length === 7 ? m.autonomy_every_day() : days.map((d) => dayName(d, 'short')).join(' ');
export const myTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const zoneName = (timeZone: string) => timeZone.replaceAll('_', ' ');

/** The days the person ticks; none is suggested. */
export function DaysField({
  value,
  disabled,
  onChange,
}: Readonly<{ value: number[]; disabled: boolean; onChange: (days: number[]) => void }>) {
  return (
    <fieldset className="auto-days" disabled={disabled}>
      <legend className="field-l">{m.autonomy_days()}</legend>
      {DAYS.map((day) => (
        <label key={day} className="terms">
          <input
            type="checkbox"
            checked={value.includes(day)}
            onChange={(event) =>
              onChange(event.target.checked ? [...value, day] : value.filter((d) => d !== day))
            }
          />
          <span>{dayName(day, 'long')}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** A full hour; none is suggested. */
export function HourField({
  label,
  value,
  onChange,
}: Readonly<{ label: string; value: string; onChange: (hour: string) => void }>) {
  return (
    <label>
      <span className="field-l">{label}</span>
      <select className="in-t" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="" disabled>
          {m.autonomy_hour()}
        </option>
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>
            {hourName(hour)}
          </option>
        ))}
      </select>
    </label>
  );
}
