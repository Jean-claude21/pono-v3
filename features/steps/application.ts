import { StepsChange, type StepLevel, type StepsResponse } from '@pono/contracts';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import { MODELS, STEPS } from './catalog.ts';
import { levelsFrom, modelFor, modelOf, type Levels } from './domain.ts';

export interface StepsDeps {
  db: Database;
  /**
   * Puts the project's checks at the code host at this level (Pono's own file). `unavailable`: the
   * host refused; nothing is then changed.
   */
  onTests?: (
    person: Person,
    repository: string,
    level: StepLevel,
  ) => Promise<'installed' | 'unavailable'>;
}

interface Person {
  id: string;
  login: string;
}

async function keptOf(db: Database, projectId: string) {
  return withSystem(db, async (c) => {
    const found = await c.query<{ levels: unknown; own: boolean; repository: string | null }>(
      `select s.levels, coalesce(r.detail = 'existing', false) as own, h.external_id as repository
       from projects p left join step_settings s on s.project_id = p.id
       left join project_resources r on r.project_id = p.id and r.step = 'ci'
       left join project_resources h on h.project_id = p.id and h.step = 'repository'
       where p.id = $1`,
      [projectId],
    );
    const row = found.rows[0];
    return {
      levels: levelsFrom(STEPS, row?.levels),
      own: row?.own ?? false,
      repository: row?.repository ?? null,
    };
  });
}

/** What the specs ask before they run the checks. */
export const stepLevels = async (db: Database, projectId: string): Promise<Levels> =>
  (await keptOf(db, projectId)).levels;

/**
 * Whether red checks of a pull request go back to the agent. The code must always build; only the
 * tests follow their level. Pono's file runs them apart (`tests`) when they only warn; in an
 * imported repository nothing tells them from the rest.
 */
export async function redGoesBack(
  db: Database,
  projectId: string,
  failed: readonly string[],
): Promise<boolean> {
  const { levels, own } = await keptOf(db, projectId);
  if (levels.tests === 'block') return true;
  return !own && !(failed.length > 0 && failed.every((name) => name === 'tests'));
}

async function view(db: Database, projectId: string): Promise<StepsResponse> {
  const { levels, own } = await keptOf(db, projectId);
  return {
    steps: STEPS.map(({ id }) => ({ id, level: levels[id]! })),
    model: modelOf(MODELS, levels),
    models: MODELS.map(({ id, levels: of }) => ({ id, levels: of })),
    ownChecks: own,
  };
}

export async function readSteps(
  deps: Pick<StepsDeps, 'db'>,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<StepsResponse> {
  return view(deps.db, (await findProject(deps.db, person.id, slug)).id);
}

export async function setSteps(
  deps: StepsDeps,
  person: Person,
  slug: string,
  input: unknown,
): Promise<StepsResponse> {
  const parsed = StepsChange.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_steps', 400);
  const project = await findProject(deps.db, person.id, slug);
  const change = parsed.data;
  const wanted =
    'model' in change ? MODELS.find((m) => m.id === change.model)?.levels : change.levels;
  if (!wanted || Object.keys(wanted).some((id) => !STEPS.some((s) => s.id === id)))
    throw new AppError('invalid_steps', 400);
  const { levels: before, own, repository } = await keptOf(deps.db, project.id);
  const levels = { ...before, ...wanted };
  if (levels.tests !== before.tests && !own && repository && deps.onTests) {
    const written = await deps.onTests(person, repository, levels.tests!);
    if (written === 'unavailable') throw new AppError('checks_not_written', 409);
  }
  await keep(deps.db, person, project, levels);
  return view(deps.db, project.id);
}

/** The level of the tests in a project that is being created, before its settings are kept. */
export const startingTests = (method: string | null): StepLevel =>
  modelFor(MODELS, method).levels.tests!;

/** A new project takes the model of its method. */
export async function startSteps(
  db: Database,
  person: Person,
  project: { id: string; slug: string },
  method: string | null,
): Promise<void> {
  await keep(db, person, project, modelFor(MODELS, method).levels);
}

const keep = (
  db: Database,
  person: Person,
  project: { id: string; slug: string },
  levels: Levels,
) =>
  withAccount(db, person.id, async (c) => {
    await c.query(
      `insert into step_settings (project_id, account_id, levels) values ($1, $2, $3)
       on conflict (project_id) do update set levels = excluded.levels, updated_at = now()`,
      [project.id, person.id, JSON.stringify(levels)],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'steps.changed',
      subject: project.slug,
      data: levels,
    });
  });
