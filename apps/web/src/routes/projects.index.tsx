import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon } from '@pono/design';
import type { ProjectsResponse, ShotsResponse, WaitingResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { ProjectShot } from '@/inbox/ProjectShot.tsx';
import { decisionsOf } from '@/inbox/waiting.ts';
import * as m from '@/paraglide/messages.js';
import { STATE_LABEL, stateClass } from '@/projects/labels.ts';
import { Shell } from '@/shell/Shell.tsx';

const listProjects = createServerFn({ method: 'GET' }).handler(async () => {
  const headers = { cookie: getRequestHeader('cookie') ?? '' };
  const api = process.env.PONO_API_URL ?? 'http://127.0.0.1:8787';
  const [projects, waiting, shots] = await Promise.all([
    fetch(`${api}/v1/projects`, { headers }),
    fetch(`${api}/v1/me/waiting`, { headers }),
    fetch(`${api}/v1/me/shots`, { headers }),
  ]);
  if (!projects.ok) throw new Error(`projects: ${projects.status}`);
  return {
    projects: ((await projects.json()) as ProjectsResponse).projects,
    waiting: waiting.ok ? ((await waiting.json()) as WaitingResponse).items : [],
    shots: shots.ok ? ((await shots.json()) as ShotsResponse).shots : [],
  };
});

export const Route = createFileRoute('/projects/')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: () => listProjects(),
  head: () => ({ meta: [{ title: `${m.nav_projects()} · ${m.meta_title()}` }] }),
  component: Projects,
});

function Projects() {
  const { viewer } = Route.useRouteContext();
  const { projects, waiting, shots } = Route.useLoaderData();
  const decisions = decisionsOf(waiting);
  const create = (
    <a className="btn pri" href="/projects/new">
      <Icon name="i-plus" />
      {m.projects_new()}
    </a>
  );
  return (
    <Shell
      title={m.nav_projects()}
      current="/projects"
      viewer={viewer}
      actions={projects.length ? create : undefined}
    >
      {projects.length === 0 ? (
        <div className="box projects-empty">
          <p className="msg">{m.projects_empty()}</p>
          {create}
        </div>
      ) : (
        <ul className="g-cards">
          {projects.map((project) => {
            const count = decisions.filter((d) => d.project.slug === project.slug).length;
            return (
              <li key={project.slug}>
                <a className="pc" href={`/projects/${project.slug}`}>
                  <ProjectShot
                    shot={shots.find((s) => s.slug === project.slug)}
                    name={project.name}
                  />
                  <span className="pc-b">
                    <span className="pc-t">
                      <span className="projects-name">{project.name}</span>
                      {project.state === 'ready' && count ? (
                        <span className="state wait">
                          <i aria-hidden="true" />
                          {m.projects_to_decide({ count: String(count) })}
                        </span>
                      ) : (
                        <span className={stateClass(project.state)}>
                          <i aria-hidden="true" />
                          {STATE_LABEL[project.state]()}
                        </span>
                      )}
                    </span>
                    {project.idea ? <span className="pc-idea">{project.idea}</span> : null}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Shell>
  );
}
