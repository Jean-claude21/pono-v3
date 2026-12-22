import { SummarySettings, type SummaryResponse } from '@pono/contracts';
import { AppError, withAccount, withSystem, type Database } from '@pono/platform';
import { mailSetting, waitingFor, type InboxDeps } from './application.ts';
import {
  hasNews,
  MAX_IMAGES,
  nextMoment,
  summaryMail,
  type Summary,
  type SummaryLine,
} from './domain-summary.ts';

interface Row {
  days: number[];
  hour: number;
  time_zone: string;
  next_at: Date;
  last_at: Date;
}
const settingsOf = (row: Row): SummarySettings => ({
  days: row.days,
  hour: row.hour,
  timeZone: row.time_zone,
});

/** The moment the person chose, and when the next summary goes; null: none. */
export async function readSummary(
  deps: Pick<InboxDeps, 'db'>,
  accountId: string,
): Promise<SummaryResponse & { lastAt: Date | null }> {
  const row = await withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<Row>(
      'select days, hour, time_zone, next_at, last_at from summary_settings where account_id = $1',
      [accountId],
    );
    return found.rows[0];
  });
  return {
    settings: row ? settingsOf(row) : null,
    nextAt: row?.next_at.toISOString() ?? null,
    lastAt: row?.last_at ?? null,
  };
}

/** Chooses the moment, or stops the summaries with null. */
export async function setSummary(
  deps: Pick<InboxDeps, 'db' | 'wakeAt'>,
  accountId: string,
  input: unknown,
): Promise<SummaryResponse> {
  if (input === null) {
    await withAccount(deps.db, accountId, (c) =>
      c.query('delete from summary_settings where account_id = $1', [accountId]),
    );
    return { settings: null, nextAt: null };
  }
  const parsed = SummarySettings.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_summary', 400);
  const next = nextMoment(parsed.data, new Date());
  await withAccount(deps.db, accountId, (c) =>
    c.query(
      `insert into summary_settings (account_id, days, hour, time_zone, next_at)
       values ($1, $2, $3, $4, $5)
       on conflict (account_id) do update set days = excluded.days, hour = excluded.hour,
         time_zone = excluded.time_zone, next_at = excluded.next_at, updated_at = now()`,
      [accountId, parsed.data.days, parsed.data.hour, parsed.data.timeZone, next],
    ),
  );
  deps.wakeAt?.(next);
  return { settings: parsed.data, nextAt: next.toISOString() };
}

/** What waits for the person and what moved since `since`, across her projects. */
export async function summaryOf(
  deps: { db: Database },
  accountId: string,
  since: Date,
): Promise<Summary> {
  const waiting = await waitingFor(deps, accountId);
  return withAccount(deps.db, accountId, async (c) => {
    const moved = await c.query<{
      id: string;
      number: string;
      title: string;
      state: string;
      at: Date | null;
      fresh: boolean;
      slug: string;
      name: string;
    }>(
      `select s.id, s.number, s.title, s.state, coalesce(s.starts_at, s.resume_at) as at,
              s.updated_at > $2 as fresh, p.slug, p.name
       from specs s join projects p on p.id = s.project_id
       where s.account_id = $1
         and ((s.state = 'on_staging' and s.updated_at > $2)
           or (s.state = 'proposed' and s.starts_at is not null)
           or s.state = 'in_progress')
       order by s.updated_at`,
      [accountId, since],
    );
    const spent = await c.query<{ seconds: string | null }>(
      `select sum(extract(epoch from coalesce(ended_at, now()) - greatest(created_at, $2))) as seconds
       from works where account_id = $1 and coalesce(ended_at, now()) > $2`,
      [accountId, since],
    );
    const lines: SummaryLine[] = waiting.map((w) => ({
      kind: w.kind,
      project: w.project,
      subject: w.subject,
      verdict: w.verdict,
      at: w.resumesAt,
      path: w.path,
      fresh: w.since > since,
    }));
    const listed = new Set(lines.map((l) => l.path));
    for (const s of moved.rows) {
      const path = `/projects/${s.slug}/specs/${s.id}`;
      // A stopped spec is already said among what waits.
      if (listed.has(path)) continue;
      lines.push({
        kind: s.state === 'on_staging' ? 'staging' : s.at ? 'planned' : 'working',
        project: { slug: s.slug, name: s.name },
        subject: `${s.number} « ${s.title} »`,
        verdict: null,
        at: s.at,
        path,
        fresh: s.fresh,
      });
    }
    const images: Summary['images'] = [];
    // What is new first: the e-mail holds a few captures only.
    const toReview = lines
      .filter((l) => l.kind === 'review')
      .sort((a, b) => Number(b.fresh) - Number(a.fresh))
      .slice(0, MAX_IMAGES);
    for (const line of toReview) {
      const found = await c.query<{ mime: string; bytes: Buffer }>(
        `select k.mime, k.bytes from captures k join works w on w.id = k.work_id
         where w.spec_id = $1 order by k.created_at desc limit 1`,
        [line.path.split('/').at(-1)],
      );
      const shot = found.rows[0];
      if (shot)
        images.push({
          id: `capture-${images.length + 1}`,
          subject: `${line.project.name} · ${line.subject}`,
          mime: shot.mime,
          bytes: shot.bytes,
        });
    }
    return { since, minutes: Math.round(Number(spent.rows[0]?.seconds ?? 0) / 60), lines, images };
  });
}

/**
 * Sends the summaries whose moment came, and returns the next moment of all (the one alarm). Each
 * moment is claimed before sending, so a restart or a second caller never sends it twice.
 */
export async function sendSummaries(deps: InboxDeps, now = new Date()): Promise<Date | null> {
  const due = await withSystem(deps.db, async (c) => {
    const found = await c.query<Row & { account_id: string; email: string | null }>(
      `select s.*, a.email from summary_settings s join accounts a on a.id = s.account_id
       where s.next_at <= $1 order by s.next_at`,
      [now],
    );
    return found.rows;
  });
  for (const row of due) {
    const claimed = await withSystem(deps.db, async (c) => {
      const updated = await c.query(
        `update summary_settings set next_at = $2, last_at = $3
         where account_id = $1 and next_at <= $3`,
        [row.account_id, nextMoment(settingsOf(row), now), now],
      );
      return updated.rowCount === 1;
    });
    if (!claimed) continue;
    try {
      if (!deps.mailer || !(await mailSetting(deps, row.account_id)).available) continue;
      const summary = await summaryOf(deps, row.account_id, row.last_at);
      if (!hasNews(summary)) continue;
      await deps.mailer.send({
        to: row.email!,
        ...summaryMail(summary, deps.publicUrl, row.time_zone),
        images: summary.images.map(({ id, mime, bytes }) => ({ id, mime, bytes })),
      });
    } catch (error) {
      // Not sent: the next summary starts from the same point, so nothing is lost.
      await withSystem(deps.db, (c) =>
        c.query('update summary_settings set last_at = $2 where account_id = $1', [
          row.account_id,
          row.last_at,
        ]),
      ).catch(() => undefined);
      deps.onFailure?.('summary_mail_failed', error);
    }
  }
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ at: Date | null }>(
      'select min(next_at) as at from summary_settings',
    );
    return found.rows[0]?.at ?? null;
  });
}
