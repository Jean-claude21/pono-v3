import { AppError, recordJournal, withAccount, type Database } from '@pono/platform';
import { findProject, resources } from '@pono/projects';
import { z } from 'zod';
import {
  accessOf,
  choicesOf,
  hostOf,
  problemOf,
  saveChoice,
  toolRow,
  type Person,
  type ToolsDeps,
} from './application.ts';
import { placeFor } from './domain.ts';

const Asked = z.object({ tool: z.uuid(), place: z.string().trim().max(200).nullish() });

export interface DatabaseMove {
  tool: string;
  place: string;
  /** The databases already on the person's account. */
  moved: string[];
}

/** The move that is not finished; null when none. */
export async function databaseMove(
  db: Database,
  accountId: string,
  projectId: string,
): Promise<DatabaseMove | null> {
  return withAccount(db, accountId, async (c) => {
    const found = await c.query<{ tool_id: string; place: string; moved: string[] }>(
      'select tool_id, place, moved from database_moves where project_id = $1',
      [projectId],
    );
    const row = found.rows[0];
    return row ? { tool: row.tool_id, place: row.place, moved: row.moved } : null;
  });
}

/** One move at a time for a project. */
const moving = new Set<string>();

/**
 * The project's databases leave Pono's account for the person's own (spec 030): same address, same
 * password, nothing copied and nothing to release. Stopped half-way, calling again finishes it.
 */
export async function takeDatabases(
  deps: ToolsDeps,
  person: Person,
  slug: string,
  input: unknown,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (project.state !== 'ready') throw new AppError('project_not_ready', 409);
  if (moving.has(project.id)) throw new AppError('databases_moving', 409);
  moving.add(project.id);
  try {
    if ((await choicesOf(deps.db, person.id, project.id)).some((c) => c.category === 'database'))
      throw new AppError('databases_taken', 409);
    // Once one is there, the account is settled: two accounts for one project would lose one of them.
    const last = await databaseMove(deps.db, person.id, project.id);
    const under = last?.moved.length ? last : null;
    const asked = Asked.safeParse(under ?? input);
    if (!asked.success) throw new AppError('tool_invalid', 422);
    const tool = await toolRow(deps.db, person, asked.data.tool);
    const { databases } = hostOf(deps, tool.kind);
    if (tool.category !== 'database' || !databases || !deps.offerDatabase)
      throw new AppError('tool_invalid', 422);
    const place = under ? { id: under.place } : placeFor(tool.places, asked.data.place);
    if (!place) throw new AppError('tool_place_missing', 422);
    await deps.settled?.(project.id);

    const own = await resources(deps.db, person.id, project.id);
    // The staging database first: if the account refuses, it is not the one customers use.
    const ids = (['database_staging', 'database_production'] as const).flatMap(
      (step) => own.find((r) => r.step === step)?.externalId ?? [],
    );
    await withAccount(deps.db, person.id, (c) =>
      c.query(
        `insert into database_moves (project_id, account_id, tool_id, place)
         values ($1, $2, $3, $4)
         on conflict (project_id) do update set tool_id = excluded.tool_id, place = excluded.place`,
        [project.id, person.id, tool.id, place.id],
      ),
    );
    const access = accessOf(deps, tool);
    const moved = new Set(under?.moved);
    for (const id of ids.filter((i) => !moved.has(i))) {
      try {
        const offer = await deps.offerDatabase(id).catch(async (error) => {
          // Pono no longer has it: the person's account took it just before a stop.
          if (await databases.has(access, { id, place: place.id }).catch(() => false)) return null;
          throw error;
        });
        if (offer) await databases.accept(access, { id, offer, place: place.id });
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        const refused = code === 'database_not_allowed' ? code : problemOf(error);
        // Said clearly before anything moved, nothing is left behind; otherwise it can be finished.
        if (!moved.size && refused !== 'tool_unreachable')
          await withAccount(deps.db, person.id, (c) =>
            c.query('delete from database_moves where project_id = $1', [project.id]),
          );
        deps.onFailure?.('database_move', error);
        throw new AppError(refused, 422);
      }
      moved.add(id);
      await withAccount(deps.db, person.id, (c) =>
        c.query('update database_moves set moved = $2 where project_id = $1', [
          project.id,
          [...moved],
        ]),
      );
    }
    await saveChoice(deps, person, project, tool, { place: place.id });
    await withAccount(deps.db, person.id, async (c) => {
      await c.query('delete from database_moves where project_id = $1', [project.id]);
      await recordJournal(c, {
        accountId: person.id,
        actor: person.login,
        kind: 'project.databases_taken',
        subject: project.slug,
        data: { tool: tool.label },
      });
    });
  } finally {
    moving.delete(project.id);
  }
}
