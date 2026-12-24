import type { ToolsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

export interface DatabaseChoice {
  tool: string;
  place: string;
}

/**
 * Where a new project's databases go (spec 038d): Pono's, or one of the person's accounts. Shown
 * only when there is a choice; it is final, and says so.
 */
export function DatabaseField({
  tools,
  value,
  onChange,
}: Readonly<{
  tools: ToolsResponse | null;
  value: DatabaseChoice | null;
  onChange: (value: DatabaseChoice | null) => void;
}>) {
  const own = (tools?.accounts ?? [])
    .filter((a) => a.categories.includes('database'))
    .flatMap((a) =>
      a.places.map((p) => ({ tool: a.id, place: p.id, label: a.label, name: p.name })),
    );
  if (!own.length) return null;
  const rows = [null, ...own];
  return (
    <fieldset className="imp">
      <legend>{m.database_choose()}</legend>
      <div className="imp-list">
        {rows.map((row) => {
          const on = row ? value?.tool === row.tool && value.place === row.place : !value;
          return (
            <label
              key={row ? `${row.tool}:${row.place}` : 'pono'}
              className={on ? 'imp-r on' : 'imp-r'}
            >
              <input
                type="radio"
                name="database"
                checked={on}
                onChange={() => onChange(row && { tool: row.tool, place: row.place })}
              />
              <span className="imp-t">
                <b>{row ? row.label : m.database_pono()}</b>
                {row ? <small>{row.name}</small> : null}
              </span>
              <span className="imp-d">
                {row ? m.database_own_detail() : m.database_pono_detail()}
              </span>
            </label>
          );
        })}
      </div>
      <p className="st-note">{m.database_final()}</p>
    </fieldset>
  );
}
