import { AutonomySettings, type AutonomyResponse } from '@pono/contracts';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import { DEFAULTS, startIn } from './domain.ts';

export interface AutonomyDeps {
  db: Database;
  /** The settings changed: what was planned with the old ones is planned again. */
  onChanged?: (projectId: string) => Promise<unknown>;
}

interface Person {
  id: string;
  login: string;
}

async function settingsOf(db: Database, projectId: string): Promise<AutonomySettings> {
  const row = await withSystem(db, async (c) => {
    const found = await c.query<{ settings: unknown }>(
      'select settings from autonomy_settings where project_id = $1',
      [projectId],
    );
    return found.rows[0];
  });
  const read = AutonomySettings.safeParse({ ...DEFAULTS, ...(row?.settings as object) });
  return read.success ? read.data : DEFAULTS;
}

/**
 * The minutes Pono worked by itself on the project over the last seven days: the works of the specs
 * it launched, until the person decided on them (then the work is hers).
 */
async function minutesUsed(db: Database, projectId: string, at: Date): Promise<number> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ seconds: string | null }>(
      `select sum(extract(epoch from coalesce(w.ended_at, now()) - w.created_at)) as seconds
       from works w join specs s on s.id = w.spec_id
       where w.project_id = $1 and s.autonomy and w.created_at > $2::timestamptz - interval '7 days'
         and not exists (select 1 from decisions d where d.spec_id = s.id and d.at < w.created_at)`,
      [projectId, at],
    );
    return Math.ceil(Number(found.rows[0]?.seconds ?? 0) / 60);
  });
}

/** The projects of an account whose plan starts nothing by itself (spec 056). */
export async function plansCut(db: Database, accountId: string): Promise<string[]> {
  return withAccount(db, accountId, async (c) => {
    const found = await c.query<{ project_id: string }>(
      `select project_id from autonomy_settings
       where account_id = $1 and settings->'listens'->>'plan' = 'false'`,
      [accountId],
    );
    return found.rows.map((r) => r.project_id);
  });
}

/** What the specs ask before Pono starts something by itself (wired in main.ts). */
export async function autonomyRules(
  deps: Pick<AutonomyDeps, 'db'>,
  projectId: string,
  at: Date,
): Promise<{
  level: AutonomySettings['level'];
  production: AutonomySettings['production'];
  fallback: boolean;
  listens: AutonomySettings['listens'];
  first: AutonomySettings['first'];
  startsAt: Date | null;
  spent: boolean;
}> {
  const settings = await settingsOf(deps.db, projectId);
  return {
    level: settings.level,
    production: settings.production,
    fallback: settings.fallback,
    listens: settings.listens,
    first: settings.first,
    startsAt: startIn(settings, at),
    spent:
      settings.weeklyMinutes !== null &&
      (await minutesUsed(deps.db, projectId, at)) >= settings.weeklyMinutes,
  };
}

async function view(deps: AutonomyDeps, projectId: string): Promise<AutonomyResponse> {
  const now = new Date();
  const settings = await settingsOf(deps.db, projectId);
  return {
    settings,
    minutesUsed: await minutesUsed(deps.db, projectId, now),
    nextStart: startIn(settings, now)?.toISOString() ?? null,
  };
}

export async function readAutonomy(
  deps: AutonomyDeps,
  person: Person,
  slug: string,
): Promise<AutonomyResponse> {
  return view(deps, (await findProject(deps.db, person.id, slug)).id);
}

/** Changes the settings given, and keeps the others. */
export async function setAutonomy(
  deps: AutonomyDeps,
  person: Person,
  slug: string,
  input: unknown,
): Promise<AutonomyResponse> {
  const project = await findProject(deps.db, person.id, slug);
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw new AppError('invalid_autonomy', 400);
  const parsed = AutonomySettings.safeParse({
    ...(await settingsOf(deps.db, project.id)),
    ...input,
  });
  if (!parsed.success) throw new AppError('invalid_autonomy', 400);
  await withAccount(deps.db, person.id, async (c) => {
    await c.query(
      `insert into autonomy_settings (project_id, account_id, settings) values ($1, $2, $3)
       on conflict (project_id) do update set settings = excluded.settings, updated_at = now()`,
      [project.id, person.id, JSON.stringify(parsed.data)],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'autonomy.changed',
      subject: project.slug,
      data: {
        level: parsed.data.level,
        production: parsed.data.production,
        windows: parsed.data.windows.length,
      },
    });
  });
  await deps.onChanged?.(project.id);
  return view(deps, project.id);
}
