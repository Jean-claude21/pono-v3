import { Hono } from 'hono';
import type {
  ImportableResponse,
  ProjectSheetResponse,
  ProjectsResponse,
  ProjectSummary,
} from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError, type Database } from '@pono/platform';
import {
  createProject,
  deleteProject,
  aimOf,
  findProject,
  importableRepositories,
  importProject,
  listProjects,
  resources,
  resumeProject,
  type Project,
  type ProjectsDeps,
} from './application.ts';
import { stepsOf } from './domain.ts';

export interface ProjectsRoutesOptions {
  db: Database;
  /** Absent when the vault or a host is not configured: creating answers `hosts_unconfigured`. */
  deps: ProjectsDeps | undefined;
  publicUrl: string;
}

function summary(project: Project): ProjectSummary {
  return {
    slug: project.slug,
    name: project.name,
    idea: project.idea,
    state: project.state,
    failedStep: project.failedStep,
    failure: project.failure,
    origin: project.origin,
    createdAt: project.createdAt.toISOString(),
  };
}

/** Console routes. The chat's `start_project` (011) will call the same application functions. */
export function projectsRoutes({ db, deps, publicUrl }: ProjectsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  for (const path of ['/v1/projects', '/v1/projects/*']) {
    app.use(path, sameOrigin(publicUrl), requireSession(db, { terms: true }));
  }
  const ready = (): ProjectsDeps => {
    if (!deps) throw new AppError('hosts_unconfigured', 503);
    return deps;
  };

  const sheet = async (accountId: string, project: Project): Promise<ProjectSheetResponse> => {
    const done = await resources(db, accountId, project.id);
    return {
      project: summary(project),
      objective: project.frame?.objective ?? null,
      aim: aimOf(project),
      steps: stepsOf(project.origin).map((step) => {
        const row = done.find((r) => r.step === step);
        return {
          step,
          done: Boolean(row),
          externalId: row?.externalId ?? null,
          url: row?.url ?? null,
          detail: row?.detail ?? null,
        };
      }),
    };
  };

  app.get('/v1/projects', async (c) =>
    c.json<ProjectsResponse>({
      projects: (await listProjects(db, c.get('account').id)).map(summary),
    }),
  );

  app.post('/v1/projects', async (c) => {
    const body = await c.req.json().catch(() => null);
    const project = await createProject(ready(), c.get('account'), body);
    return c.json<ProjectSheetResponse>(await sheet(c.get('account').id, project), 201);
  });

  // Declared before `/:slug`, which would take `importable` as a project name.
  app.get('/v1/projects/importable', async (c) =>
    c.json<ImportableResponse>({
      repositories: await importableRepositories(ready(), c.get('account')),
    }),
  );

  app.post('/v1/projects/import', async (c) => {
    const body = await c.req.json().catch(() => null);
    const project = await importProject(ready(), c.get('account'), body);
    return c.json<ProjectSheetResponse>(await sheet(c.get('account').id, project), 201);
  });

  app.get('/v1/projects/:slug', async (c) => {
    const project = await findProject(db, c.get('account').id, c.req.param('slug'));
    return c.json<ProjectSheetResponse>(await sheet(c.get('account').id, project));
  });

  app.delete('/v1/projects/:slug', async (c) => {
    const body = await c.req.json().catch(() => null);
    return c.json(await deleteProject(ready(), c.get('account'), c.req.param('slug'), body));
  });

  app.post('/v1/projects/:slug/resume', async (c) => {
    const project = await resumeProject(ready(), c.get('account'), c.req.param('slug'));
    return c.json<ProjectSheetResponse>(await sheet(c.get('account').id, project));
  });

  return app;
}
