import { TOOL_CATEGORIES, type StackResponse } from '@pono/contracts';
import { AppError, withAccount } from '@pono/platform';
import { findProject } from '@pono/projects';
import { chooseTool, choicesOf, hostOf, type Person, type ToolsDeps } from './application.ts';
import { GIVES, senderPlace, StackChoice, type Category, type Place } from './domain.ts';

interface StackRow {
  category: Category;
  kind: string;
  tool_id: string | null;
  place: string | null;
  sender: string | null;
}
interface Account {
  id: string;
  label: string;
  places: Place[];
}

/** Where a new project can go: a place made for it when the tool makes some, else one that exists. */
const placesFor = (places: readonly Place[]): readonly Place[] => {
  const fresh = places.filter((p) => p.fresh);
  return fresh.length ? fresh : places;
};

/** One line of the stack as it stands today: what it would use, and what the person still has to say. */
function standing(row: StackRow, accounts: readonly Account[]): StackResponse['stack'][number] {
  const account =
    accounts.find((a) => a.id === row.tool_id) ?? (accounts.length === 1 ? accounts[0] : undefined);
  const said = { category: row.category, kind: row.kind, sender: row.sender };
  if (!account)
    return { ...said, tool: null, place: null, needs: accounts.length ? 'account' : 'link' };
  if (GIVES[row.category]?.by === 'sender') {
    const place = senderPlace(account.places, row.sender ?? '')?.id ?? null;
    return { ...said, tool: account.id, place, needs: place === null ? 'sender' : null };
  }
  const places = placesFor(account.places);
  const place =
    places.find((p) => p.id === row.place) ?? (places.length === 1 ? places[0] : undefined);
  return { ...said, tool: account.id, place: place?.id ?? null, needs: place ? null : 'place' };
}

/** The person's default tool for each need they chose one for. */
export async function readStack(
  deps: Pick<ToolsDeps, 'db'>,
  person: Pick<Person, 'id'>,
): Promise<StackResponse> {
  return withAccount(deps.db, person.id, async (c) => {
    const rows = await c.query<StackRow>(
      'select category, kind, tool_id, place, sender from stack_tools where account_id = $1',
      [person.id],
    );
    const accounts = await c.query<Account & { kind: string }>(
      'select id, kind, label, places from tool_accounts where account_id = $1',
      [person.id],
    );
    return {
      stack: TOOL_CATEGORIES.flatMap((category) => {
        const row = rows.rows.find((r) => r.category === category);
        return row
          ? [
              standing(
                row,
                accounts.rows.filter((a) => a.kind === row.kind),
              ),
            ]
          : [];
      }),
    };
  });
}

/** Chooses the default for one need; the tool may be linked later. No existing project moves (C7). */
export async function setStack(
  deps: Pick<ToolsDeps, 'db' | 'hosts'>,
  person: Pick<Person, 'id'>,
  category: Category,
  input: unknown,
): Promise<void> {
  const parsed = StackChoice.safeParse(input);
  if (!parsed.success) throw new AppError('tool_invalid', 422);
  const { kind, tool, place, sender } = parsed.data;
  if (!hostOf(deps, kind).categories.includes(category)) throw new AppError('tool_invalid', 422);
  await withAccount(deps.db, person.id, async (c) => {
    if (tool) {
      const found = await c.query<Account>(
        'select id, label, places from tool_accounts where id = $1 and account_id = $2 and kind = $3',
        [tool, person.id, kind],
      );
      const account = found.rows[0];
      if (!account) throw new AppError('tool_invalid', 422);
      if (place && !account.places.some((p) => p.id === place))
        throw new AppError('tool_place_missing', 422);
      if (sender && !senderPlace(account.places, sender))
        throw new AppError('tool_sender_refused', 422);
    }
    await c.query(
      `insert into stack_tools (account_id, category, kind, tool_id, place, sender)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (account_id, category) do update set kind = excluded.kind,
         tool_id = excluded.tool_id, place = excluded.place, sender = excluded.sender, chosen_at = now()`,
      [person.id, category, kind, tool ?? null, place ?? null, sender || null],
    );
  });
}

export const clearStack = (
  deps: Pick<ToolsDeps, 'db'>,
  person: Pick<Person, 'id'>,
  category: Category,
): Promise<void> =>
  withAccount(deps.db, person.id, async (c) => {
    await c.query('delete from stack_tools where account_id = $1 and category = $2', [
      person.id,
      category,
    ]);
  });

/** Where a new project's databases go when the person said nothing: their stack's account, or Pono's. */
export async function stackDatabase(
  deps: Pick<ToolsDeps, 'db'>,
  person: Pick<Person, 'id'>,
): Promise<{ tool: string; place: string } | null> {
  const line = (await readStack(deps, person)).stack.find((s) => s.category === 'database');
  if (!line) return null;
  // The place of the databases is final: never another one in silence.
  if (line.needs || !line.tool || !line.place) throw new AppError('stack_database_missing', 422);
  return { tool: line.tool, place: line.place };
}

/**
 * A project just created takes the person's stack, need by need, the way a choice by hand does. A
 * tool that refuses never spoils the project: it is noted with its reason, to be taken again (C5).
 */
export async function takeStack(
  deps: ToolsDeps,
  person: Person,
  slug: string,
  only?: Category,
): Promise<void> {
  const { stack } = await readStack(deps, person);
  const wanted = stack.filter((s) => s.category !== 'database' && (!only || s.category === only));
  if (!wanted.length) return;
  const project = await findProject(deps.db, person.id, slug);
  const chosen = await choicesOf(deps.db, person.id, project.id);
  for (const { category, kind, tool, place, sender, needs } of wanted) {
    if (chosen.some((c) => c.category === category)) continue;
    let problem: string | null = needs && `stack_${needs}`;
    if (!problem)
      try {
        await chooseTool(deps, person, slug, category, { tool, place, sender });
      } catch (error) {
        if (!(error instanceof AppError)) deps.onFailure?.('stack_failed', error);
        problem = error instanceof AppError ? error.code : 'tool_unreachable';
      }
    if (problem)
      await withAccount(deps.db, person.id, (c) =>
        c.query(
          `insert into stack_misses (project_id, account_id, category, kind, problem)
           values ($1, $2, $3, $4, $5)
           on conflict (project_id, category) do update set kind = excluded.kind, problem = excluded.problem`,
          [project.id, person.id, category, kind, problem],
        ),
      );
  }
}
