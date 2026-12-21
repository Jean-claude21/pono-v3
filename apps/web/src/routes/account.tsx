import { useId, useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon } from '@pono/design';
import type { MeResponse, ProjectsResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';

/** The person's projects, named in what the deletion takes (spec 031); null when unavailable. */
const loadProjects = createServerFn({ method: 'GET' }).handler(async () => {
  const response = await fetch(
    `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects`,
    { headers: { cookie: getRequestHeader('cookie') ?? '' } },
  );
  if (!response.ok) return null;
  return ((await response.json()) as ProjectsResponse).projects.map((p) => p.name);
});

export const Route = createFileRoute('/account')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async () => ({ projects: await loadProjects() }),
  head: () => ({ meta: [{ title: `${m.account_title()} · ${m.meta_title()}` }] }),
  component: Account,
});

function Account() {
  const { viewer } = Route.useRouteContext();
  const { projects } = Route.useLoaderData();
  return (
    <Shell title={m.account_title()} current="/account" viewer={viewer}>
      <div className="thread">
        <div className="col">
          <section className="box" aria-labelledby="account-who">
            <header className="box-h">
              <h2 id="account-who">{viewer.name ?? viewer.login}</h2>
            </header>
            <div className="box-b account-b">
              <p className="st-note">{m.account_login({ login: viewer.login })}</p>
            </div>
          </section>
          <section className="box" aria-labelledby="account-copy">
            <header className="box-h">
              <h2 id="account-copy">{m.account_copy_title()}</h2>
            </header>
            <div className="box-b account-b">
              <p className="st-note">{m.account_copy_intro()}</p>
              <a className="btn" href="/v1/me/data" download>
                {m.account_copy_button()}
              </a>
            </div>
          </section>
          <section className="box" aria-labelledby="account-keep">
            <header className="box-h">
              <h2 id="account-keep">{m.account_keep_title()}</h2>
            </header>
            <div className="box-b account-b">
              <p className="st-note">{m.account_keep_journal()}</p>
              <a className="account-link" href="/legal/privacy">
                {m.account_keep_privacy()}
              </a>
            </div>
          </section>
          <DeleteAccount viewer={viewer} projects={projects} />
        </div>
      </div>
    </Shell>
  );
}

const PROBLEM: Record<string, () => string> = {
  confirmation_mismatch: m.account_error_confirmation,
  work_running: m.account_error_work_running,
};

/**
 * Deleting the account (spec 031): what goes is said first, repositories stay unless the box is
 * ticked, and the button only works once the login is written.
 */
function DeleteAccount({ viewer, projects }: { viewer: MeResponse; projects: string[] | null }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [withRepositories, setWithRepositories] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === viewer.login.toLowerCase();

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (!matches) return;
    setBusy(true);
    setProblem(null);
    const response = await sendJson('DELETE', '/v1/me/account', {
      confirm: typed,
      repositories: withRepositories,
    }).catch(() => null);
    if (response?.ok) {
      window.location.href = '/sign-in';
      return;
    }
    setBusy(false);
    if (!response) return setProblem(m.error_network());
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    setProblem((PROBLEM[body?.error?.code ?? ''] ?? m.account_error_failed)());
  }

  return (
    <section className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.account_delete_title()}</h2>
      </header>
      {open ? (
        <form className="box-b agent-form del-f" onSubmit={remove}>
          <div className="project-plan">
            <p>{m.delete_goes()}</p>
            <ul>
              <li>
                {projects && projects.length
                  ? m.account_delete_projects({ names: projects.join(', ') })
                  : m.account_delete_no_project()}
              </li>
              <li>{m.account_delete_rest()}</li>
            </ul>
          </div>
          {projects && projects.length ? (
            <label className="terms" htmlFor={`${id}-repo`}>
              <input
                id={`${id}-repo`}
                type="checkbox"
                checked={withRepositories}
                onChange={(e) => setWithRepositories(e.target.checked)}
              />
              <span>{m.account_delete_repositories()}</span>
            </label>
          ) : null}
          <div className="field">
            <label htmlFor={`${id}-login`}>
              {m.account_delete_confirm({ login: viewer.login })}
            </label>
            <input
              id={`${id}-login`}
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
              {busy ? m.delete_running() : m.account_delete_button()}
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
          <p className="st-note">{m.account_delete_intro()}</p>
          <button type="button" className="btn" onClick={() => setOpen(true)}>
            {m.account_delete_open()}
          </button>
        </div>
      )}
    </section>
  );
}
