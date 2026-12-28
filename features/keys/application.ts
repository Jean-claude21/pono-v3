import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Vault,
} from '@pono/platform';
import {
  AGENTS,
  checkConnection,
  isAgent,
  QuotaReport,
  sealContext,
  type Agent,
} from './domain.ts';

export interface AgentStatus {
  agent: Agent;
  connectedAt: Date | null;
  quotas: { window: string; usedPercent: number | null; resetsAt: Date | null; observedAt: Date }[];
}

interface Person {
  id: string;
  login: string;
}

/** Seals and keeps the person's connection for one agent, replacing the previous one. */
export async function connectAgent(
  db: Database,
  vault: Vault,
  person: Person,
  agent: Agent,
  pasted: string,
): Promise<void> {
  const checked = checkConnection(agent, pasted);
  if (!checked.ok) throw new AppError(checked.problem, 400);
  const sealed = vault.seal(checked.value, sealContext(person.id, agent));
  await withAccount(db, person.id, async (c) => {
    await c.query(
      `insert into agent_connections (account_id, agent, sealed) values ($1, $2, $3)
       on conflict (account_id, agent) do update set sealed = excluded.sealed, connected_at = now()`,
      [person.id, agent, sealed],
    );
    // A new secret may be another subscription: the quotas seen with the old one no longer hold.
    await c.query('delete from agent_quotas where account_id = $1 and agent = $2', [
      person.id,
      agent,
    ]);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'agent.connected',
      subject: agent,
    });
  });
}

/** Forgets the connection and its measured quotas everywhere (sandboxes lose it at their next work, spec 006). */
export async function disconnectAgent(db: Database, person: Person, agent: Agent): Promise<void> {
  await withAccount(db, person.id, async (c) => {
    const removed = await c.query(
      'delete from agent_connections where account_id = $1 and agent = $2',
      [person.id, agent],
    );
    await c.query('delete from agent_quotas where account_id = $1 and agent = $2', [
      person.id,
      agent,
    ]);
    if (removed.rowCount) {
      await recordJournal(c, {
        accountId: person.id,
        actor: person.login,
        kind: 'agent.disconnected',
        subject: agent,
      });
    }
  });
}

/** What the console shows: connected or not, since when, and the last quotas; never the value. */
export async function agentStatuses(db: Database, accountId: string): Promise<AgentStatus[]> {
  return withAccount(db, accountId, async (c) => {
    const connections = await c.query<{ agent: Agent; connected_at: Date }>(
      'select agent, connected_at from agent_connections where account_id = $1',
      [accountId],
    );
    const quotas = await c.query<{
      agent: Agent;
      quota_window: string;
      used_percent: string | null;
      resets_at: Date | null;
      observed_at: Date;
    }>(
      'select agent, quota_window, used_percent, resets_at, observed_at from agent_quotas where account_id = $1 order by quota_window',
      [accountId],
    );
    return AGENTS.map((agent) => ({
      agent,
      connectedAt: connections.rows.find((row) => row.agent === agent)?.connected_at ?? null,
      quotas: quotas.rows
        .filter((row) => row.agent === agent)
        .map((row) => ({
          window: row.quota_window,
          usedPercent: row.used_percent === null ? null : Number(row.used_percent),
          resetsAt: row.resets_at,
          observedAt: row.observed_at,
        })),
    }));
  });
}

/**
 * The connection in clear, for the work runner only (spec 007): Pono itself, never an API answer.
 * Null when the person has not connected this agent, or when nothing connects it (spec 064).
 */
export async function openConnection(
  db: Database,
  vault: Vault,
  accountId: string,
  agent: string,
): Promise<string | null> {
  if (!isAgent(agent)) return null;
  const sealed = await withSystem(db, async (c) => {
    const result = await c.query<{ sealed: string }>(
      'select sealed from agent_connections where account_id = $1 and agent = $2',
      [accountId, agent],
    );
    return result.rows[0]?.sealed ?? null;
  });
  return sealed === null ? null : vault.open(sealed, sealContext(accountId, agent));
}

/** Keeps the latest quota an agent reported during a work (spec 007 calls it). */
export async function recordQuota(
  db: Database,
  accountId: string,
  agent: string,
  report: QuotaReport,
): Promise<void> {
  if (!isAgent(agent)) return;
  const quota = QuotaReport.parse(report);
  await withSystem(db, (c) =>
    c.query(
      `insert into agent_quotas (account_id, agent, quota_window, used_percent, resets_at, observed_at)
       values ($1, $2, $3, $4, $5, now())
       on conflict (account_id, agent, quota_window)
       do update set used_percent = excluded.used_percent, resets_at = excluded.resets_at, observed_at = now()`,
      [accountId, agent, quota.window, quota.usedPercent, quota.resetsAt],
    ),
  );
}
