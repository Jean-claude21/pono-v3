import { AppError, recordJournal, withAccount, type Database } from '@pono/platform';
import { baseMethods, methodText, readMethod, type KnownMethod } from './read.ts';

interface Person {
  id: string;
  login: string;
}

/** Pono's base methods, then the person's own (a broken one is left out). */
export async function listMethods(db: Database, accountId: string): Promise<KnownMethod[]> {
  const rows = await withAccount(
    db,
    accountId,
    async (c) =>
      (
        await c.query<{ text: string }>(
          'select text from methods where account_id = $1 order by id',
          [accountId],
        )
      ).rows,
  );
  const mine = rows.flatMap((row) => {
    const { method } = readMethod(row.text);
    return method ? [{ method, text: row.text, mine: true }] : [];
  });
  return [...baseMethods(), ...mine];
}

export async function findMethod(
  db: Database,
  accountId: string,
  id: unknown,
): Promise<KnownMethod | null> {
  return (await listMethods(db, accountId)).find((m) => m.method.id === id) ?? null;
}

export type SaveResult =
  | { saved: KnownMethod; replaced: boolean; problems?: undefined }
  | { problems: string[]; saved?: undefined };

/**
 * Keeps one of the person's methods (spec 015, C5), given as YAML text or as data. Nothing is kept
 * while it has a problem; the same id replaces their own; a base method's id is refused.
 */
export async function saveMethod(
  db: Database,
  person: Person,
  input: unknown,
): Promise<SaveResult> {
  if (input === null || input === undefined) throw new AppError('invalid_method', 400);
  const text = typeof input === 'string' ? input : methodText(input);
  if (text.length > 20_000) return { problems: ['The method is longer than 20,000 characters.'] };
  const { method, problems } = readMethod(text);
  if (!method || problems.length) return { problems };
  if (baseMethods().some((b) => b.method.id === method.id))
    return {
      problems: [
        `The id « ${method.id} » belongs to a base method of Pono: give your method another id.`,
      ],
    };
  const replaced = await withAccount(db, person.id, async (c) => {
    const result = await c.query<{ inserted: boolean }>(
      `insert into methods (account_id, id, text) values ($1, $2, $3)
       on conflict (account_id, id) do update set text = excluded.text, updated_at = now()
       returning (xmax = 0) as inserted`,
      [person.id, method.id, text],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'method.saved',
      subject: method.id,
    });
    return !result.rows[0]!.inserted;
  });
  return { saved: { method, text, mine: true }, replaced };
}
