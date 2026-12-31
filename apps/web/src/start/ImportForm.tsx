import { useEffect, useState, type FormEvent } from 'react';
import type { ImportableResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { DatabaseField } from '@/tools/DatabaseField.tsx';
import { opened, Problem, useDatabase, type Means } from './opened.tsx';

type Repository = ImportableResponse['repositories'][number];

/** An existing repository brought into Pono (spec 022): what changes is said before the button. */
export function ImportForm({ tools, stack }: Readonly<Means>) {
  const [database, setDatabase] = useDatabase(stack);
  const [repositories, setRepositories] = useState<Repository[] | null>(null);
  const [filter, setFilter] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const response = await fetch('/v1/projects/importable', { credentials: 'same-origin' }).catch(
        () => null,
      );
      if (!live) return;
      if (!response?.ok) {
        setRepositories([]);
        const body = (await response?.json().catch(() => null)) as {
          error?: { code?: string };
        } | null;
        return setProblem(response ? (body?.error?.code ?? 'host_failed') : 'network');
      }
      setRepositories(((await response.json()) as ImportableResponse).repositories);
    })();
    return () => {
      live = false;
    };
  }, []);

  const needle = filter.trim().toLowerCase();
  const shown = (repositories ?? []).filter((r) => r.fullName.toLowerCase().includes(needle));
  const name = chosen?.split('/')[1] ?? '';

  async function bring(event: FormEvent) {
    event.preventDefault();
    if (!chosen) return;
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', '/v1/projects/import', {
      repository: chosen,
      database,
    }).catch(() => null);
    const code = await opened(response);
    if (code) {
      setBusy(false);
      setProblem(code);
    }
  }

  return (
    <form className="box project-form" onSubmit={bring}>
      <div className="box-b agent-form">
        {repositories === null ? (
          <p className="st-note" role="status">
            {m.import_loading()}
          </p>
        ) : repositories.length === 0 && !problem ? (
          <p className="st-note">{m.import_none()}</p>
        ) : repositories.length ? (
          <fieldset className="imp">
            <legend>{m.import_choose()}</legend>
            <input
              className="in-t"
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={m.import_filter()}
              aria-label={m.import_filter()}
              autoComplete="off"
            />
            <div className="imp-list">
              {shown.length ? (
                shown.map((r) => (
                  <label key={r.fullName} className={chosen === r.fullName ? 'imp-r on' : 'imp-r'}>
                    <input
                      type="radio"
                      name="repository"
                      value={r.fullName}
                      checked={chosen === r.fullName}
                      onChange={() => setChosen(r.fullName)}
                    />
                    <span className="imp-t">
                      <b>{r.fullName}</b>
                      <small>{r.private ? m.import_private() : m.import_public()}</small>
                    </span>
                    {r.description ? <span className="imp-d">{r.description}</span> : null}
                  </label>
                ))
              ) : (
                <p className="st-note">{m.import_no_match()}</p>
              )}
            </div>
          </fieldset>
        ) : null}
        <DatabaseField tools={tools} stack={stack} value={database} onChange={setDatabase} />
        <div className="project-plan">
          <p>{m.import_plan_intro()}</p>
          <ul>
            <li>{m.import_plan_branches()}</li>
            <li>{m.import_plan_files()}</li>
            <li>{m.import_plan_ci()}</li>
          </ul>
          <p>{m.import_change_intro()}</p>
          <ul>
            <li>{m.import_change_protection()}</li>
            <li>{m.import_change_databases()}</li>
          </ul>
        </div>
        {problem ? <Problem code={problem} next="/projects/new" /> : null}
        <div className="acts">
          <button type="submit" className="btn pri" disabled={busy || !chosen}>
            {busy
              ? m.project_importing()
              : chosen
                ? m.import_button({ name })
                : m.import_button_none()}
          </button>
          {busy ? null : (
            <a className="btn ghost" href="/projects">
              {m.agents_cancel()}
            </a>
          )}
        </div>
        {busy ? <p className="st-note">{m.project_creating_note()}</p> : null}
      </div>
    </form>
  );
}
