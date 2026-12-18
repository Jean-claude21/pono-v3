import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon } from '@pono/design';
import type { ProjectsResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { STATE_LABEL, stateClass } from '@/projects/labels.ts';
import { Shell } from '@/shell/Shell.tsx';

const listProjects = createServerFn({ method: 'GET' }).handler(async () => {
  const response = await fetch(
    `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects`,
    { headers: { cookie: getRequestHeader('cookie') ?? '' } },
  );
  if (!response.ok) throw new Error(`projects: ${response.status}`);
  return ((await response.json()) as ProjectsResponse).projects;
});

export const Route = createFileRoute('/projects/')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: () => listProjects(),
  head: () => ({ meta: [{ title: `${m.nav_projects()} · ${m.meta_title()}` }] }),
  component: Projects,
});

function Projects() {
  const { viewer } = Route.useRouteContext();
  const projects = Route.useLoaderData();
  return (
    <Shell title={m.nav_projects()} current="/projects" viewer={viewer}>
      <div className="thread">
        <div className="col">
          {projects.length === 0 ? (
            <div className="box projects-empty">
              <p className="msg">{m.projects_empty()}</p>
              <a className="btn pri" href="/projects/new">
                <Icon name="i-plus" />
                {m.projects_new()}
              </a>
            </div>
          ) : (
            <>
              <div className="projects-head">
                <p className="msg">
                  <b>{m.nav_projects()}</b> · <span className="num">{projects.length}</span>
                </p>
                <a className="btn pri" href="/projects/new">
                  <Icon name="i-plus" />
                  {m.projects_new()}
                </a>
              </div>
              <ul className="projects">
                {projects.map((project) => (
                  <li key={project.slug}>
                    <a href={`/projects/${project.slug}`}>
                      <span className="projects-name">{project.name}</span>
                      <span className={stateClass(project.state)}>
                        <i aria-hidden="true" />
                        {STATE_LABEL[project.state]()}
                      </span>
                      {project.idea ? <span className="projects-idea">{project.idea}</span> : null}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
