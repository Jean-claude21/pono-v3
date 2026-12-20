import {
  AppError,
  recordJournal,
  withAccount,
  type Database,
  type Scoped,
  type Vault,
} from '@pono/platform';
import { findMethod } from '@pono/methods';
import {
  BRANCHES,
  databaseContext,
  databaseName,
  NewProject,
  nextStep,
  slugFor,
  startingFiles,
  type ProjectFrame,
  type ProjectState,
  type Step,
} from './domain.ts';
import type { DatabaseHost, RepositoryHost } from './ports.ts';

/** The codes a person can act on; anything else is reported as `host_failed`. */
const KNOWN = new Set(['repository_exists', 'host_failed', 'reconnect_required']);

function failureCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && KNOWN.has(code) ? code : 'host_failed';
}

export interface ProjectsDeps {
  db: Database;
  vault: Vault;
  repositories: RepositoryHost;
  databases: DatabaseHost;
  /** A usable token to act as the person at the repository host (accounts' grant, D-015). */
  repositoryToken: (accountId: string) => Promise<string>;
}

interface Person {
  id: string;
  login: string;
}

export interface Project {
  id: string;
  slug: string;
  name: string;
  idea: string;
  state: ProjectState;
  failedStep: Step | null;
  failure: string | null;
  createdAt: Date;
  /** The framing agreed in the chat, null when the project was created from a name and an idea. */
  frame: ProjectFrame | null;
}

export interface ProjectResource {
  step: Step;
  externalId: string | null;
  url: string | null;
  detail: string | null;
  doneAt: Date;
}

interface ProjectRow {
  id: string;
  slug: string;
  name: string;
  idea: string;
  state: ProjectState;
  failed_step: Step | null;
  failure: string | null;
  created_at: Date;
  frame: ProjectFrame | null;
}

const COLUMNS = 'id, slug, name, idea, state, failed_step, failure, created_at, frame';

function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    idea: row.idea,
    state: row.state,
    failedStep: row.failed_step,
    failure: row.failure,
    createdAt: row.created_at,
    frame: row.frame,
  };
}

/**
 * Creates the project, then runs its steps. A repository name already taken stops everything
 * before any resource exists: the project is forgotten and `repository_exists` is answered, so the
 * person picks another name. Any other failure leaves the project « failed » at that step.
 */
export async function createProject(
  deps: ProjectsDeps,
  person: Person,
  input: unknown,
): Promise<Project> {
  const parsed = NewProject.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_project', 400);
  const slug = slugFor(parsed.data.name);
  if (!slug) throw new AppError('invalid_project', 400);
  const frame = await frameOf(deps.db, person.id, parsed.data);
  const project = await withAccount(deps.db, person.id, async (c) => {
    const inserted = await c.query<ProjectRow>(
      `insert into projects (account_id, slug, name, idea, frame) values ($1, $2, $3, $4, $5)
       on conflict (account_id, slug) do nothing returning ${COLUMNS}`,
      [person.id, slug, parsed.data.name, parsed.data.idea, frame ? JSON.stringify(frame) : null],
    );
    if (inserted.rowCount === 0) throw new AppError('project_exists', 409);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.created',
      subject: slug,
    });
    return toProject(inserted.rows[0]!);
  });
  const result = await runSteps(deps, person, project);
  if (
    result.state === 'failed' &&
    result.failedStep === 'repository' &&
    result.failure === 'repository_exists'
  ) {
    await withAccount(deps.db, person.id, (c) =>
      c.query('delete from projects where account_id = $1 and id = $2', [person.id, project.id]),
    );
    throw new AppError('repository_exists', 409);
  }
  return result;
}

/**
 * The framing to keep (spec 015): a method brings its phases unless the person agreed others. Null
 * when nothing was framed: the project starts with a short brief and an empty plan, as before.
 */
async function frameOf(
  db: Database,
  accountId: string,
  input: NewProject,
): Promise<ProjectFrame | null> {
  if (!input.method && !input.brief && !input.phases) return null;
  const known = input.method ? await findMethod(db, accountId, input.method) : null;
  if (input.method && !known) throw new AppError('method_not_found', 404);
  const method = known?.method;
  return {
    method: method ? { id: method.id, label: method.label, text: known.text } : null,
    brief: input.brief ?? {},
    phases:
      input.phases ??
      method?.phases.map((p) => ({
        title: p.title,
        ...(p.exit ? { exit: p.exit } : {}),
        specs: [...p.specs],
      })) ??
      [],
  };
}

/** Runs the steps left after a failure; finished ones are not redone. */
export async function resumeProject(
  deps: ProjectsDeps,
  person: Person,
  slug: string,
): Promise<Project> {
  const project = await findProject(deps.db, person.id, slug);
  if (project.state === 'ready') return project;
  return runSteps(deps, person, project);
}

async function runSteps(deps: ProjectsDeps, person: Person, project: Project): Promise<Project> {
  const done = new Set((await resources(deps.db, person.id, project.id)).map((r) => r.step));
  await setState(deps.db, person.id, project.id, 'creating', null, null);
  for (let step = nextStep(done); step; step = nextStep(done)) {
    try {
      const outcome = await runStep(deps, person, project, step);
      await withAccount(deps.db, person.id, (c) =>
        c.query(
          `insert into project_resources (project_id, account_id, step, external_id, url, detail, sealed)
           values ($1, $2, $3, $4, $5, $6, $7) on conflict (project_id, step) do nothing`,
          [
            project.id,
            person.id,
            step,
            outcome.externalId ?? null,
            outcome.url ?? null,
            outcome.detail ?? null,
            outcome.sealed ?? null,
          ],
        ),
      );
      done.add(step);
    } catch (error) {
      const code = failureCode(error);
      await withAccount(deps.db, person.id, async (c) => {
        await setStateIn(c, project.id, 'failed', step, code);
        await recordJournal(c, {
          accountId: person.id,
          actor: person.login,
          kind: 'project.step_failed',
          subject: project.slug,
          data: { step, code },
        });
      });
      return findProject(deps.db, person.id, project.slug);
    }
  }
  await withAccount(deps.db, person.id, async (c) => {
    await setStateIn(c, project.id, 'ready', null, null);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.ready',
      subject: project.slug,
    });
  });
  return findProject(deps.db, person.id, project.slug);
}

interface Outcome {
  externalId?: string;
  url?: string;
  detail?: string;
  sealed?: string;
}

async function runStep(
  deps: ProjectsDeps,
  person: Person,
  project: Project,
  step: Step,
): Promise<Outcome> {
  const repository = async () => {
    const row = (await resources(deps.db, person.id, project.id)).find(
      (r) => r.step === 'repository',
    );
    return row!.externalId!;
  };
  switch (step) {
    case 'repository': {
      const token = await deps.repositoryToken(person.id);
      const created = await deps.repositories.create(token, {
        name: project.slug,
        description: project.idea,
      });
      return { externalId: created.fullName, url: created.url };
    }
    case 'seed': {
      const token = await deps.repositoryToken(person.id);
      await deps.repositories.seed(token, await repository(), startingFiles(project));
      return {};
    }
    case 'ci': {
      const token = await deps.repositoryToken(person.id);
      return {
        detail: await deps.repositories.pipeline(token, await repository()),
      };
    }
    case 'staging_branch': {
      const token = await deps.repositoryToken(person.id);
      await deps.repositories.branch(token, await repository(), 'staging');
      return {};
    }
    case 'protection': {
      const token = await deps.repositoryToken(person.id);
      return { detail: await deps.repositories.protect(token, await repository(), BRANCHES) };
    }
    case 'database_production':
    case 'database_staging': {
      const kind = step === 'database_production' ? 'production' : 'staging';
      const database = await deps.databases.create(databaseName(project.slug, project.id, kind));
      return {
        externalId: database.id,
        detail: database.region,
        sealed: deps.vault.seal(database.connectionUri, databaseContext(project.id, step)),
      };
    }
  }
}

async function setState(
  db: Database,
  accountId: string,
  projectId: string,
  state: ProjectState,
  step: Step | null,
  failure: string | null,
) {
  await withAccount(db, accountId, (c) => setStateIn(c, projectId, state, step, failure));
}

async function setStateIn(
  c: Scoped,
  projectId: string,
  state: ProjectState,
  step: Step | null,
  failure: string | null,
) {
  await c.query(
    'update projects set state = $2, failed_step = $3, failure = $4, updated_at = now() where id = $1',
    [projectId, state, step, failure],
  );
}

export async function listProjects(db: Database, accountId: string): Promise<Project[]> {
  return withAccount(db, accountId, async (c) =>
    (
      await c.query<ProjectRow>(
        `select ${COLUMNS} from projects where account_id = $1 order by created_at desc`,
        [accountId],
      )
    ).rows.map(toProject),
  );
}

export async function findProject(db: Database, accountId: string, slug: string): Promise<Project> {
  const row = await withAccount(db, accountId, (c) =>
    c.query<ProjectRow>(`select ${COLUMNS} from projects where account_id = $1 and slug = $2`, [
      accountId,
      slug,
    ]),
  );
  if (row.rowCount === 0) throw new AppError('not_found', 404);
  return toProject(row.rows[0]!);
}

/** What was created; never the sealed addresses. */
export async function resources(
  db: Database,
  accountId: string,
  projectId: string,
): Promise<ProjectResource[]> {
  return withAccount(db, accountId, async (c) =>
    (
      await c.query<{
        step: Step;
        external_id: string | null;
        url: string | null;
        detail: string | null;
        done_at: Date;
      }>(
        'select step, external_id, url, detail, done_at from project_resources where account_id = $1 and project_id = $2',
        [accountId, projectId],
      )
    ).rows.map((r) => ({
      step: r.step,
      externalId: r.external_id,
      url: r.url,
      detail: r.detail,
      doneAt: r.done_at,
    })),
  );
}
