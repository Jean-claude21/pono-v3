import type { ProjectObjective, StepLevel } from '@pono/contracts';
import {
  AppError,
  recordJournal,
  withAccount,
  type Database,
  type Scoped,
  type Vault,
} from '@pono/platform';
import { findMethod, inFrench, levelOf } from '@pono/methods';
import { MOCKUP_NAME, objectiveSheets, objectiveText, readObjective } from '@pono/objectives';
import { starterFiles } from '@pono/starters';
import {
  BRANCHES,
  databaseContext,
  databaseName,
  DeleteProject,
  ImportProject,
  missingFiles,
  NewProject,
  nextStep,
  slugFor,
  startingFiles,
  type PhaseInput,
  type ProjectBrief,
  type ProjectFrame,
  type ProjectOrigin,
  type ProjectStarter,
  withStarter,
  type ProjectState,
  type Step,
} from './domain.ts';
import type { DatabaseHost, RepositoryHost } from './ports.ts';

/** The codes a person can act on; anything else is reported as `host_failed`. */
const KNOWN = new Set([
  'repository_exists',
  'repository_not_found',
  'repository_not_allowed',
  'repository_empty',
  'host_failed',
  'reconnect_required',
]);

/** An import that cannot start (C6): the project is forgotten and the code answered. */
const IMPORT_REFUSALS: Record<string, number> = {
  repository_not_found: 404,
  repository_not_allowed: 403,
  repository_empty: 409,
};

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
  /** The project's databases go to the person's own account (spec 038d): refused, nothing starts. */
  ownDatabase?: (
    person: { id: string; login: string },
    project: { id: string; slug: string },
    choice: { tool: string; place?: string | null | undefined },
  ) => Promise<void>;
  /** The person's default tools (spec 046): the account for the databases, null for Pono's own. */
  stackDatabase?: (person: Person) => Promise<NewProject['database']>;
  /** A project of their own is ready: it takes the rest of the stack. Never throws. */
  onReady?: (person: Person, project: Project) => Promise<void>;
  /** How far the tests go in a project being created (spec 050). */
  testsOf?: (project: Pick<Project, 'starter' | 'frame'>) => StepLevel;
  /**
   * What other features own outside Pono's database (spec 022b): the sandbox and the mirror. Runs
   * first; throws `work_running` while an agent works. Must accept what is already gone.
   */
  beforeDelete?: (input: {
    accountId: string;
    projectId: string;
    repository: string | null;
  }) => Promise<void>;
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
  /** Created by Pono, or an existing repository brought in (spec 022). */
  origin: ProjectOrigin;
  /** What a created project started from (spec 023). */
  starter: ProjectStarter;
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
  origin: ProjectOrigin;
  source_repository: string | null;
  starter: ProjectStarter;
}

const COLUMNS =
  'id, slug, name, idea, state, failed_step, failure, created_at, frame, origin, source_repository, starter';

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
    origin: row.origin,
    starter: row.starter,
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
  const database = await databaseOf(deps, person, parsed.data.database);
  const project = await withAccount(deps.db, person.id, async (c) => {
    const inserted = await c.query<ProjectRow>(
      `insert into projects (account_id, slug, name, idea, frame, starter) values ($1, $2, $3, $4, $5, $6)
       on conflict (account_id, slug) do nothing returning ${COLUMNS}`,
      [
        person.id,
        slug,
        parsed.data.name,
        parsed.data.idea,
        frame ? JSON.stringify(frame) : null,
        parsed.data.starter,
      ],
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
  await useOwnDatabase(deps, person, project, database);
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
 * Imports an existing repository (spec 022). A repository unknown, not administered by the person,
 * empty or already in Pono stops everything before any resource exists (C6).
 */
export async function importProject(
  deps: ProjectsDeps,
  person: Person,
  input: unknown,
): Promise<Project> {
  const parsed = ImportProject.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_repository', 400);
  const asked = parsed.data.repository.includes('/')
    ? parsed.data.repository
    : `${person.login}/${parsed.data.repository}`;
  const repoName = asked.split('/')[1]!;
  const slug = slugFor(repoName);
  if (!slug) throw new AppError('invalid_repository', 400);
  const frame = await frameOf(deps.db, person.id, {
    name: repoName,
    starter: 'none',
    ...parsed.data,
  });
  const database = await databaseOf(deps, person, parsed.data.database);
  const project = await withAccount(deps.db, person.id, async (c) => {
    const known = await c.query(
      `select 1 from projects p where p.account_id = $1 and (lower(p.source_repository) = lower($2)
         or exists (select 1 from project_resources r where r.project_id = p.id
                    and r.step = 'repository' and lower(r.external_id) = lower($2)))`,
      [person.id, asked],
    );
    if (known.rowCount) throw new AppError('repository_in_pono', 409);
    const inserted = await c.query<ProjectRow>(
      `insert into projects (account_id, slug, name, idea, frame, origin, source_repository)
       values ($1, $2, $3, $4, $5, 'imported', $6)
       on conflict (account_id, slug) do nothing returning ${COLUMNS}`,
      [person.id, slug, repoName, parsed.data.idea, frame ? JSON.stringify(frame) : null, asked],
    );
    if (inserted.rowCount === 0) throw new AppError('project_exists', 409);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.imported',
      subject: slug,
      data: { repository: asked },
    });
    return toProject(inserted.rows[0]!);
  });
  await useOwnDatabase(deps, person, project, database);
  const result = await runSteps(deps, person, project);
  const refused =
    result.failedStep === 'repository' && result.failure
      ? IMPORT_REFUSALS[result.failure]
      : undefined;
  if (result.state === 'failed' && refused) {
    await withAccount(deps.db, person.id, (c) =>
      c.query('delete from projects where account_id = $1 and id = $2', [person.id, project.id]),
    );
    throw new AppError(result.failure!, refused);
  }
  return result;
}

/** The repositories the person can import (C1): administered, not already in Pono. */
export async function importableRepositories(
  deps: ProjectsDeps,
  person: Person,
): Promise<{ fullName: string; description: string; private: boolean; url: string }[]> {
  const token = await deps.repositoryToken(person.id);
  const all = await deps.repositories.importable(token);
  const taken = await withAccount(deps.db, person.id, async (c) => {
    const rows = await c.query<{ name: string }>(
      `select lower(external_id) as name from project_resources
       where account_id = $1 and step = 'repository' and external_id is not null
       union select lower(source_repository) from projects
       where account_id = $1 and source_repository is not null`,
      [person.id],
    );
    return new Set(rows.rows.map((r) => r.name));
  });
  return all.filter((r) => !taken.has(r.fullName.toLowerCase()));
}

const MOCKUP_PHASE = {
  fr: {
    title: 'La maquette',
    exit: 'La personne a touché les écrans et dit « oui ».',
    specs: [MOCKUP_NAME.fr],
  },
  en: {
    title: 'The mockup',
    exit: 'The person touched the screens and said “yes”.',
    specs: [MOCKUP_NAME.en],
  },
} as const satisfies Record<'fr' | 'en', PhaseInput>;

/** The brief's sections, from what was agreed in the conversation (spec 072). */
function briefOf(
  objective: ProjectObjective,
  { sheet, goal }: NonNullable<ReturnType<typeof readObjective>>,
): ProjectBrief {
  const { lang } = objective;
  const at = sheet.questions.findIndex((q) => q.id === 'audience');
  const audience = at < 0 ? undefined : objective.answers[at]?.answer;
  return {
    ...(audience ? { audience } : {}),
    success: objective.goal ? goal.name[lang] : objective.wish || goal.name[lang],
  };
}

/** The goal planned, as the person reads it; null for a project made without the conversation. */
export function aimOf({ frame }: Pick<Project, 'frame'>): { fr: string; en: string } | null {
  const objective = frame?.objective;
  if (!objective) return null;
  if (!objective.goal) return { fr: objective.wish, en: objective.wish };
  return readObjective(objectiveSheets(), objective, objective.lang)?.goal.name ?? null;
}

/** `.pono/objective.yaml`, for a project told in the conversation. */
const objectiveFile = ({ frame }: Pick<Project, 'frame'>) =>
  frame?.objective
    ? [
        {
          path: '.pono/objective.yaml',
          content: objectiveText(objectiveSheets(), frame.objective, frame.objective.lang),
        },
      ]
    : [];

/**
 * The framing to keep (spec 015): a method brings its phases unless the person agreed others. Null
 * when nothing was framed: the project starts with a short brief and an empty plan, as before.
 */
async function frameOf(
  db: Database,
  accountId: string,
  input: NewProject,
): Promise<ProjectFrame | null> {
  const { objective } = input;
  if (!input.method && !input.brief && !input.phases && !input.level && !objective) return null;
  const read = objective ? readObjective(objectiveSheets(), objective, objective.lang) : null;
  if (objective && !read) throw new AppError('invalid_project', 400);
  const asked = input.method ?? read?.sheet.method;
  const known = asked ? await findMethod(db, accountId, asked) : null;
  if (asked && !known) throw new AppError('method_not_found', 404);
  const method = known?.method;
  const plan = method ? levelOf(method, input.level ?? 'launch') : null;
  // The base methods are written in English; a project told in French has its plan in French.
  const say = objective?.lang === 'fr' ? inFrench : (text: string) => text;
  return {
    ...(input.level
      ? {
          level: {
            id: input.level,
            for: plan?.for ? say(plan.for) : null,
            leavesOut: plan?.leavesOut ? say(plan.leavesOut) : null,
          },
        }
      : {}),
    method: method ? { id: method.id, label: method.label, text: known.text } : null,
    brief: { ...(objective && read ? briefOf(objective, read) : {}), ...input.brief },
    phases: [
      // Something to touch before any real code (spec 072).
      ...(objective ? [MOCKUP_PHASE[objective.lang]] : []),
      ...(input.phases ??
        plan?.phases.map((p) => ({
          title: say(p.title),
          ...(p.exit ? { exit: say(p.exit) } : {}),
          specs: p.specs.map(say),
        })) ??
        []),
    ],
    ...(objective ? { objective } : {}),
  };
}

/**
 * Writes the framing of a project that already exists (spec 061): its files on `staging` in one
 * commit, and the framing Pono keeps. Files left as they were add no commit.
 */
export async function writeFrame(
  deps: ProjectsDeps,
  person: Person,
  slug: string,
  frame: ProjectFrame,
  files: { path: string; content: string }[],
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (project.state !== 'ready') throw new AppError('project_not_ready', 409);
  const repository = (await resources(deps.db, person.id, project.id)).find(
    (r) => r.step === 'repository',
  )?.externalId;
  if (!repository) throw new AppError('project_not_ready', 409);
  if (files.length)
    await deps.repositories.addFiles(
      await deps.repositoryToken(person.id),
      repository,
      'staging',
      files,
      'Frame the project: brief and plan',
    );
  await withAccount(deps.db, person.id, async (c) => {
    await c.query('update projects set frame = $2, updated_at = now() where id = $1', [
      project.id,
      JSON.stringify(frame),
    ]);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.framed',
      subject: slug,
      data: { level: frame.level?.id ?? null, phases: frame.phases.length },
    });
  });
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

/** Where the databases go: what was said, else what the person's stack says, before anything exists. */
const databaseOf = async (deps: ProjectsDeps, person: Person, said: NewProject['database']) =>
  said === undefined ? deps.stackDatabase?.(person) : said;

/** The person's own database account, taken before any resource exists; refused, no project is left. */
async function useOwnDatabase(
  deps: ProjectsDeps,
  person: Person,
  project: Project,
  choice: NewProject['database'],
): Promise<void> {
  if (!choice) return;
  try {
    if (!deps.ownDatabase) throw new AppError('tool_unknown', 404);
    await deps.ownDatabase(person, project, choice);
  } catch (error) {
    await withAccount(deps.db, person.id, (c) =>
      c.query('delete from projects where account_id = $1 and id = $2', [person.id, project.id]),
    );
    throw error;
  }
}

async function runSteps(deps: ProjectsDeps, person: Person, project: Project): Promise<Project> {
  const done = new Set((await resources(deps.db, person.id, project.id)).map((r) => r.step));
  await setState(deps.db, person.id, project.id, 'creating', null, null);
  for (let step = nextStep(done, project.origin); step; step = nextStep(done, project.origin)) {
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
  const ready = await findProject(deps.db, person.id, project.slug);
  await deps.onReady?.(person, ready);
  return ready;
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
  if (project.origin === 'imported') {
    const imported = await importStep(deps, person, project, step, repository);
    if (imported) return imported;
  }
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
      const starter = project.starter === 'app' ? starterFiles(project) : null;
      await deps.repositories.seed(
        token,
        await repository(),
        withStarter([...startingFiles(project), ...objectiveFile(project)], starter),
      );
      return {};
    }
    case 'ci': {
      const token = await deps.repositoryToken(person.id);
      return {
        detail: await deps.repositories.pipeline(
          token,
          await repository(),
          'main',
          deps.testsOf?.(project),
        ),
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
      const database = await deps.databases.create(
        databaseName(project.slug, project.id, kind),
        project.id,
      );
      return {
        externalId: database.id,
        detail: database.region,
        sealed: deps.vault.seal(database.connectionUri, databaseContext(project.id, step)),
      };
    }
  }
}

/**
 * The steps that differ for an imported repository (spec 022); null for those done as at creation
 * (protection, databases).
 */
async function importStep(
  deps: ProjectsDeps,
  person: Person,
  project: Project,
  step: Step,
  repository: () => Promise<string>,
): Promise<Outcome | null> {
  const token = () => deps.repositoryToken(person.id);
  switch (step) {
    case 'repository': {
      const source = await withAccount(deps.db, person.id, (c) =>
        c.query<{ source_repository: string }>(
          'select source_repository from projects where id = $1',
          [project.id],
        ),
      );
      const adopted = await deps.repositories.adopt(
        await token(),
        source.rows[0]!.source_repository,
      );
      // The repository's own description is the idea when the person gave none.
      await withAccount(deps.db, person.id, (c) =>
        c.query("update projects set idea = $2 where id = $1 and idea = ''", [
          project.id,
          adopted.description.slice(0, 500),
        ]),
      );
      return {
        externalId: adopted.fullName,
        url: adopted.url,
        ...(adopted.mainCreated ? { detail: 'main_created' } : {}),
      };
    }
    case 'seed': {
      const t = await token();
      const name = await repository();
      const fresh = await findProject(deps.db, person.id, project.slug);
      const files = missingFiles(fresh, await deps.repositories.paths(t, name, 'staging'));
      await deps.repositories.addFiles(
        t,
        name,
        'staging',
        files,
        "Add Pono's brief and plan files (only those missing)",
      );
      return { detail: files.map((f) => f.path).join(', ') || 'none' };
    }
    case 'ci': {
      const t = await token();
      const name = await repository();
      if (await deps.repositories.ownChecks(t, name, 'staging')) return { detail: 'existing' };
      return { detail: await deps.repositories.pipeline(t, name, 'staging') };
    }
    default:
      return null;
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

/**
 * Deletes a project (spec 022b): the sandbox and mirror, the databases, the repository only when
 * asked, then its rows. Each host accepts what is already gone, so a failure leaves the project in
 * place and deleting again finishes the work.
 */
export async function deleteProject(
  deps: ProjectsDeps,
  person: Person,
  slug: string,
  input: unknown,
): Promise<{ repositoryDeleted: boolean; repository: string | null }> {
  const parsed = DeleteProject.safeParse(input ?? {});
  if (!parsed.success) throw new AppError('invalid_confirmation', 400);
  const project = await findProject(deps.db, person.id, slug);
  if (!namesProject(parsed.data.confirm, project)) throw new AppError('confirmation_mismatch', 400);
  const owned = await resources(deps.db, person.id, project.id);
  const repository = owned.find((r) => r.step === 'repository')?.externalId ?? null;
  try {
    await deps.beforeDelete?.({ accountId: person.id, projectId: project.id, repository });
    for (const step of ['database_production', 'database_staging'] as const) {
      const id = owned.find((r) => r.step === step)?.externalId;
      if (id) await deps.databases.delete(id);
    }
    if (parsed.data.repository && repository)
      await deps.repositories.remove(await deps.repositoryToken(person.id), repository);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(failureCode(error), failureCode(error) === 'reconnect_required' ? 401 : 502);
  }
  const repositoryDeleted = Boolean(parsed.data.repository && repository);
  await forgetProject(deps.db, person, project, 'project.deleted', {
    origin: project.origin,
    repository,
    repositoryDeleted,
  });
  return { repositoryDeleted, repository };
}

/** Removes the project's rows and says so in the journal; what lives outside Pono is untouched. */
export async function forgetProject(
  db: Database,
  person: Person,
  project: Pick<Project, 'id' | 'slug'>,
  kind: 'project.deleted' | 'project.left',
  data: Record<string, unknown>,
): Promise<void> {
  await withAccount(db, person.id, async (c) => {
    await c.query('delete from projects where account_id = $1 and id = $2', [
      person.id,
      project.id,
    ]);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind,
      subject: project.slug,
      data,
    });
  });
}

/** Whether what the person wrote is the project's name, or its id. */
export function namesProject(said: string, project: Pick<Project, 'name' | 'slug'>): boolean {
  const written = said.trim().toLowerCase();
  return written === project.slug || written === project.name.trim().toLowerCase();
}

/** The sealed address of one of the project's databases, opened: for Pono's server only. */
export async function databaseAddress(
  deps: Pick<ProjectsDeps, 'db' | 'vault'>,
  accountId: string,
  projectId: string,
  step: 'database_production' | 'database_staging',
): Promise<string | null> {
  const found = await withAccount(deps.db, accountId, (c) =>
    c.query<{ sealed: string | null }>(
      `select sealed from project_resources
       where account_id = $1 and project_id = $2 and step = $3`,
      [accountId, projectId, step],
    ),
  );
  const sealed = found.rows[0]?.sealed;
  return sealed ? deps.vault.open(sealed, databaseContext(projectId, step)) : null;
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

/** What was agreed at the start of a project, for what only knows its id. */
export async function frameOfProject(
  db: Database,
  accountId: string,
  projectId: string,
): Promise<Pick<Project, 'slug' | 'frame'> | null> {
  const found = await withAccount(db, accountId, (c) =>
    c.query<ProjectRow>(`select ${COLUMNS} from projects where account_id = $1 and id = $2`, [
      accountId,
      projectId,
    ]),
  );
  return found.rows[0] ? toProject(found.rows[0]) : null;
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
