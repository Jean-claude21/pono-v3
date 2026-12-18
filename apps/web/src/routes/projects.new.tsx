import { useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { Icon } from '@pono/design';
import type { ProjectSheetResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { PROJECT_PROBLEM } from '@/projects/labels.ts';
import { Shell } from '@/shell/Shell.tsx';

export const Route = createFileRoute('/projects/new')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  head: () => ({ meta: [{ title: `${m.projects_new()} · ${m.meta_title()}` }] }),
  component: NewProject,
});

/** The same rule as the server (projects' slugFor): the preview never promises another name. */
function preview(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}

function NewProject() {
  const { viewer } = Route.useRouteContext();
  const [name, setName] = useState('');
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const slug = preview(name);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', '/v1/projects', { name, idea }).catch(() => null);
    if (!response) {
      setBusy(false);
      return setProblem('network');
    }
    if (response.ok) {
      const sheet = (await response.json()) as ProjectSheetResponse;
      window.location.href = `/projects/${sheet.project.slug}`;
      return;
    }
    setBusy(false);
    const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    setProblem(body?.error?.code ?? 'host_failed');
  }

  return (
    <Shell title={m.projects_new()} current="/projects" viewer={viewer}>
      <div className="thread">
        <div className="col">
          <form className="box project-form" onSubmit={create}>
            <div className="box-b agent-form">
              <div className="field">
                <label htmlFor="name">{m.project_name()}</label>
                <input
                  id="name"
                  className="in-t"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  autoComplete="off"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="idea">{m.project_idea()}</label>
                <textarea
                  id="idea"
                  className="in-ta"
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  maxLength={500}
                />
              </div>
              <div className="project-plan">
                <p>{m.project_plan_intro()}</p>
                <ul>
                  <li>{m.project_plan_repository({ name: slug || '…' })}</li>
                  <li>{m.project_plan_branches()}</li>
                  <li>{m.project_plan_databases()}</li>
                </ul>
              </div>
              {problem ? (
                <p className="err" role="alert">
                  <Icon name="i-alert" />
                  <span>
                    {problem === 'network'
                      ? m.error_network()
                      : (PROJECT_PROBLEM[problem] ?? PROJECT_PROBLEM.host_failed!)()}
                    {problem === 'reconnect_required' ? (
                      <>
                        {' '}
                        <a href="/auth/reconnect?next=/projects/new">{m.project_reconnect()}</a>
                      </>
                    ) : null}
                  </span>
                </p>
              ) : null}
              <div className="acts">
                <button type="submit" className="btn pri" disabled={busy || slug.length < 2}>
                  {busy ? m.project_creating() : m.project_create()}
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
        </div>
      </div>
    </Shell>
  );
}
