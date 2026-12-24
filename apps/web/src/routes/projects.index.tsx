import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon } from '@pono/design';
import type {
  ProjectsResponse,
  SharedProjectsResponse,
  ShotsResponse,
  WaitingResponse,
} from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { ProjectShot } from '@/inbox/ProjectShot.tsx';
import { decisionsOf } from '@/inbox/waiting.ts';
import { ROLE_LABEL } from '@/members/labels.ts';
import * as m from '@/paraglide/messages.js';
import { STATE_LABEL, stateClass } from '@/projects/labels.ts';
import { Shell } from '@/shell/Shell.tsx';

const listProjects = createServerFn({ method: 'GET' }).handler(async () => {
  const headers = { cookie: getRequestHeader('cookie') ?? '' };
  const api = process.env.PONO_API_URL ?? 'http://127.0.0.1:8787';
  const [projects, waiting, shots, shared] = await Promise.all([
    fetch(`${api}/v1/projects`, { headers }),
    fetch(`${api}/v1/me/waiting`, { headers }),
    fetch(`${api}/v1/me/shots`, { headers }),
    fetch(`${api}/v1/shared`, { headers }),
  ]);
  if (!projects.ok) throw new Error(`projects: ${projects.status}`);
  return {
    projects: ((await projects.json()) as ProjectsResponse).projects,
    waiting: waiting.ok ? ((await waiting.json()) as WaitingResponse).items : [],
    shots: shots.ok ? ((await shots.json()) as ShotsResponse).shots : [],
    shared: shared.ok ? ((await shared.json()) as SharedProjectsResponse).projects : [],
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
  const { projects, waiting, shots, shared } = Route.useLoaderData();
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
      {shared.length ? (
        <section className="stack" aria-labelledby="shared-h">
          <h2 id="shared-h" className="sub-h">
            {m.shared_title()}
          </h2>
          <ul className="projects">
            {shared.map((project) => (
              <li key={project.id}>
                <a href={`/shared/${project.id}`}>
                  <span className="projects-name">{project.name}</span>
                  <span className="state idle">{ROLE_LABEL[project.role]()}</span>
                  <span className="projects-idea">
                    {[m.shared_by({ owner: project.owner }), project.idea]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Shell>
  );
}
