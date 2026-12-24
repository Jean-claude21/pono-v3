import { useId, useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { PROJECT_PROBLEM } from '@/projects/labels.ts';

/**
 * Deleting a project (spec 022b): what goes is said first, the repository stays unless the box is
 * ticked, and the button only works once the project's name is written.
 */
export function DeleteCard({
  slug,
  name,
  repository,
  imported,
  ready,
}: {
  slug: string;
  name: string;
  repository: string | null;
  imported: boolean;
  /** Created: it can be left instead (spec 030). */
  ready: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [withRepository, setWithRepository] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const said = typed.trim().toLowerCase();
  const matches = said === slug || said === name.trim().toLowerCase();

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (!matches) return;
    setBusy(true);
    setProblem(null);
    const response = await sendJson('DELETE', `/v1/projects/${slug}`, {
      confirm: typed,
      repository: withRepository,
    }).catch(() => null);
    if (response?.ok) {
      window.location.href = '/projects';
      return;
    }
    setBusy(false);
    if (!response) return setProblem(m.error_network());
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    setProblem((PROJECT_PROBLEM[body?.error?.code ?? ''] ?? PROJECT_PROBLEM.host_failed!)());
  }

  return (
    <section className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.delete_title()}</h2>
      </header>
      {open ? (
        <form className="box-b agent-form del-f" onSubmit={remove}>
          <div className="project-plan">
            <p>{m.delete_goes()}</p>
            <ul>
              <li>{m.delete_goes_databases()}</li>
              <li>{m.delete_goes_sites()}</li>
              <li>{m.delete_goes_sandbox()}</li>
              <li>{m.delete_goes_rows()}</li>
            </ul>
            {ready ? <p>{m.delete_keep()}</p> : null}
          </div>
          {repository ? (
            <label className="terms" htmlFor={`${id}-repo`}>
              <input
                id={`${id}-repo`}
                type="checkbox"
                checked={withRepository}
                onChange={(e) => setWithRepository(e.target.checked)}
              />
              <span>
                {m.delete_repository({ repository })}
                {imported ? (
                  <small className="sheet-n">{m.delete_repository_imported()}</small>
                ) : null}
              </span>
            </label>
          ) : null}
          <div className="field">
            <label htmlFor={`${id}-name`}>{m.delete_confirm_label({ name })}</label>
            <input
              id={`${id}-name`}
              className="in-t"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          {problem ? (
            <p className="err" role="alert">
              <Icon name="i-alert" />
              <span>{problem}</span>
            </p>
          ) : null}
          <div className="acts">
            <button type="submit" className="btn danger" disabled={busy || !matches}>
              {busy
                ? m.delete_running()
                : withRepository
                  ? m.delete_button_repository()
                  : m.delete_button()}
            </button>
            {busy ? null : (
              <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
                {m.agents_cancel()}
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="box-b del-intro">
          <p className="st-note">{m.delete_intro()}</p>
          <button type="button" className="btn" onClick={() => setOpen(true)}>
            {m.delete_open()}
          </button>
        </div>
      )}
    </section>
  );
}
