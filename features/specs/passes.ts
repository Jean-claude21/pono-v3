import { withSystem, type Database } from '@pono/platform';
import type { PassEnd, PassPoint, SpecPass } from '@pono/contracts';
import { afterPass, weigh } from './domain-passes.ts';

const ROUND = '(select count(*)::int from decisions where spec_id = $1)';

/** The passes since the person's last word, oldest first. */
export async function passesOf(db: Database, specId: string): Promise<SpecPass[]> {
  return withSystem(db, async (c) => {
    const found = await c.query<{
      n: number;
      points: PassPoint[];
      ended: PassEnd;
      created_at: Date;
    }>(
      `select n, points, ended, created_at from spec_passes
       where spec_id = $1 and round = ${ROUND} order by n`,
      [specId],
    );
    return found.rows.map(({ n, points, ended, created_at }) => ({
      n,
      points,
      ended,
      at: created_at.toISOString(),
    }));
  });
}

/**
 * Keeps what a pass left open and says what comes next. `n` is the number of times the agent was
 * already sent back, plus one: a pass read again after an interruption replaces itself.
 */
export async function keepPass(
  db: Database,
  row: { id: string; account_id: string },
  pass: { n: number; points: PassPoint[]; limit: number },
): Promise<PassEnd> {
  return withSystem(db, async (c) => {
    const before = await c.query<{ weight: number }>(
      `select weight from spec_passes where spec_id = $1 and round = ${ROUND} and n < $2 order by n`,
      [row.id, pass.n],
    );
    const weight = weigh(pass.points);
    const ended = afterPass([...before.rows.map((r) => r.weight), weight], pass.limit);
    await c.query(
      `insert into spec_passes (spec_id, account_id, round, n, points, weight, ended)
       values ($1, $2, ${ROUND}, $3, $4, $5, $6)
       on conflict (spec_id, round, n) do update set points = excluded.points,
         weight = excluded.weight, ended = excluded.ended, created_at = now()`,
      [row.id, row.account_id, pass.n, JSON.stringify(pass.points), weight, ended],
    );
    return ended;
  });
}
