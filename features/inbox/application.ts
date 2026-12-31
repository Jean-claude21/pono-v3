import { withAccount, withSystem, type Database } from '@pono/platform';
import {
  askKey,
  mailOf,
  releaseKey,
  secretKey,
  specKey,
  type Waiting,
  type WaitingKind,
} from './domain.ts';

import type { BoardFacts } from './board.ts';

/** Sends one e-mail (an adapter chosen in main.ts); throws when the service refuses. */
export interface Mailer {
  send(message: {
    to: string;
    subject: string;
    text: string;
    html: string;
    /** Shown inside the html as `cid:<id>` (spec 036). */
    images?: { id: string; mime: string; bytes: Buffer }[];
  }): Promise<void>;
}

export interface InboxDeps {
  db: Database;
  /** Null when no mailer is configured: the screen still lists, nothing is sent. */
  mailer: Mailer | null;
  publicUrl: string;
  onFailure?: (code: string, error: unknown) => void;
  /** Asks for `sendSummaries` at that hour (spec 036): the one alarm of the server. */
  wakeAt?: (at: Date) => void;
  /** What other features have waiting for the person, each with its key: failed releases (025). */
  others?: (accountId: string) => Promise<Waiting[]>;
  /** What is online, and what it changed, for the board (spec 053). */
  board?: BoardFacts;
}

const STOPPED = ['done', 'stopped', 'interrupted', 'failed'];

/** What waits for the person's word across her projects, the oldest first (spec 027). */
export async function waitingFor(
  deps: Pick<InboxDeps, 'db' | 'others'>,
  accountId: string,
): Promise<Waiting[]> {
  const others = (await deps.others?.(accountId)) ?? [];
  // As the system: a member's login is on their own account (039).
  const logins = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; login: string }>(
      `select distinct a.id, a.login from specs s join accounts a on a.id = s.proposed_member
       where s.account_id = $1 and s.state = 'proposed'`,
      [accountId],
    );
    return new Map(found.rows.map((r) => [r.id, r.login]));
  });
  return withAccount(deps.db, accountId, async (c) => {
    const specs = await c.query<{
      id: string;
      number: string;
      title: string;
      state: string;
      proposed_by: string;
      proposed_member: string | null;
      updated_at: Date;
      slug: string;
      name: string;
      last_state: string | null;
      last_ended: Date | null;
      resets_at: Date | null;
      resume_at: Date | null;
      starts_at: Date | null;
      held: 'no_window' | 'budget' | null;
      items: { verdict: string }[] | null;
    }>(
      `select s.id, s.number, s.title, s.state, s.proposed_by, s.proposed_member, s.updated_at, s.resume_at, s.starts_at, s.held, p.slug, p.name,
              w.state as last_state, w.ended_at as last_ended, w.resets_at, v.items
       from specs s join projects p on p.id = s.project_id
       left join lateral (select state, ended_at, resets_at from works
                          where spec_id = s.id order by created_at desc limit 1) w on true
       left join lateral (select items from verdicts
                          where spec_id = s.id and state = 'done' order by created_at desc limit 1) v on true
       where s.account_id = $1 and (s.state = 'proposed' or (s.state = 'to_review' and s.accept_by is null)
         -- What was asked while the agent was busy waits for the agent, not for the person (038).
         or (s.state = 'in_progress' and s.ask is null))`,
      [accountId],
    );
    const secrets = await c.query<{
      id: string;
      name: string;
      created_at: Date;
      slug: string;
      pname: string;
    }>(
      `select r.id, r.name, r.created_at, p.slug, p.name as pname
       from secret_requests r join projects p on p.id = r.project_id
       where r.account_id = $1 and r.closed_at is null`,
      [accountId],
    );
    const items: Waiting[] = [...others];
    for (const s of specs.rows) {
      // Stuck: the spec's last work (build or check) ended without a delivery. At its usage limit,
      // the agent did not fail; it waits for the person only when Pono planned no relaunch (037).
      const ended = s.last_state !== null && STOPPED.includes(s.last_state);
      const kind: WaitingKind | null =
        s.state === 'proposed'
          ? s.starts_at
            ? null
            : 'validate'
          : s.state === 'to_review'
            ? 'review'
            : s.last_state === 'waiting_quota'
              ? s.resume_at
                ? null
                : 'limit'
              : ended
                ? 'stuck'
                : null;
      if (!kind) continue;
      const since =
        kind === 'stuck' || kind === 'limit' ? (s.last_ended ?? s.updated_at) : s.updated_at;
      const judged = kind === 'review' && Array.isArray(s.items) && s.items.length;
      items.push({
        kind,
        project: { slug: s.slug, name: s.name },
        subject: `${s.number} « ${s.title} »`,
        ...(s.proposed_by === 'production' ? { repairs: true } : {}),
        ...(kind === 'validate' && s.proposed_by === 'member'
          ? { from: logins.get(s.proposed_member ?? '') ?? null }
          : {}),
        verdict: judged
          ? {
              pass: s.items!.filter((i) => i.verdict === 'pass').length,
              fail: s.items!.filter((i) => i.verdict === 'fail').length,
              total: s.items!.length,
            }
          : null,
        since,
        resumesAt: kind === 'limit' ? s.resets_at : null,
        held: kind === 'validate' ? s.held : null,
        path: `/projects/${s.slug}/specs/${s.id}`,
        key: specKey(s.id, kind, since),
      });
    }
    for (const r of secrets.rows) {
      items.push({
        kind: 'secret',
        project: { slug: r.slug, name: r.pname },
        subject: r.name,
        verdict: null,
        since: r.created_at,
        resumesAt: null,
        held: null,
        path: `/projects/${r.slug}?tab=tools&view=secrets`,
        key: secretKey(r.id),
      });
    }
    return items.sort((a, b) => +a.since - +b.since);
  });
}

/** Whether e-mails go: the person's choice, and whether Pono can send and knows her address. */
export async function mailSetting(
  deps: Pick<InboxDeps, 'db' | 'mailer'>,
  accountId: string,
): Promise<{ enabled: boolean; available: boolean }> {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{ email: string | null; mail: boolean | null }>(
      `select a.email, s.mail from accounts a left join inbox_settings s on s.account_id = a.id
       where a.id = $1`,
      [accountId],
    );
    const row = found.rows[0];
    return {
      enabled: row?.mail ?? true,
      available: Boolean(deps.mailer && row?.email),
    };
  });
}

export async function setMail(
  deps: Pick<InboxDeps, 'db'>,
  accountId: string,
  enabled: boolean,
): Promise<void> {
  await withAccount(deps.db, accountId, (c) =>
    c.query(
      `insert into inbox_settings (account_id, mail) values ($1, $2)
       on conflict (account_id) do update set mail = excluded.mail, updated_at = now()`,
      [accountId, enabled],
    ),
  );
}

/**
 * Pono just created a wait (a review proposed a spec, an agent delivered or stopped, an agent asked
 * a secret): one e-mail for it, once, when the person wants e-mails and Pono can send. Never throws.
 */
export async function notifyWaiting(
  deps: InboxDeps,
  event: {
    accountId: string;
    specId?: string;
    secretRequestId?: string;
    releaseId?: string;
    signalId?: string;
    loopId?: string;
    instructionId?: string;
    goalId?: string;
    askId?: string;
    arrivalId?: string;
  },
): Promise<'sent' | 'skipped'> {
  try {
    if (!deps.mailer) return 'skipped';
    const setting = await mailSetting(deps, event.accountId);
    if (!setting.enabled || !setting.available) return 'skipped';
    const prefix = event.specId
      ? `spec:${event.specId}:`
      : event.secretRequestId
        ? secretKey(event.secretRequestId)
        : event.releaseId
          ? releaseKey(event.releaseId)
          : event.signalId
            ? `signal:${event.signalId}:`
            : event.loopId
              ? `loop:${event.loopId}:`
              : event.instructionId
                ? `instruction:${event.instructionId}:`
                : event.goalId
                  ? `goal:${event.goalId}:`
                  : event.askId
                    ? askKey(event.askId)
                    : event.arrivalId
                      ? `ring:${event.arrivalId}:`
                      : null;
    if (!prefix) return 'skipped';
    const item = (await waitingFor(deps, event.accountId)).find((w) => w.key.startsWith(prefix));
    if (!item) return 'skipped';
    const to = await withSystem(deps.db, async (c) => {
      const claimed = await c.query(
        'insert into inbox_sent (account_id, key) values ($1, $2) on conflict do nothing',
        [event.accountId, item.key],
      );
      if (!claimed.rowCount) return null;
      const found = await c.query<{ email: string | null }>(
        'select email from accounts where id = $1',
        [event.accountId],
      );
      return found.rows[0]?.email ?? null;
    });
    if (!to) return 'skipped';
    await deps.mailer.send({ to, ...mailOf(item, deps.publicUrl) });
    return 'sent';
  } catch (error) {
    deps.onFailure?.('inbox_mail_failed', error);
    return 'skipped';
  }
}
