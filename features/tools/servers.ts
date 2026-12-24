import type { ProjectServersResponse } from '@pono/contracts';
import { AppError, recordJournal, withAccount, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import { hostOf, toolRow, type Person, type ToolsDeps } from './application.ts';
import {
  FIRST_RULES,
  levelOf,
  ServerChange,
  type Exceptions,
  type Gesture,
  type GestureRules,
} from './gestures.ts';

/** At most this many servers open in one project. */
const SERVERS_MAX = 10;

/** An outcome that never came is not « under way » for ever: it may have been done. */
export const ASK_STATE = `case when k.state = 'running' and k.decided_at < now() - interval '2 minutes'
  then 'unknown' else k.state end`;

/** The servers a project's agent may use, under which rules, and what it asked there (spec 048). */
export async function projectServers(
  deps: { db: Database },
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<ProjectServersResponse> {
  const project = await findProject(deps.db, person.id, slug);
  return withAccount(deps.db, person.id, async (c) => {
    const servers = await c.query<{
      tool_id: string;
      rules: GestureRules;
      exceptions: Exceptions;
      gestures: Gesture[] | null;
    }>(
      `select s.tool_id, s.rules, s.exceptions, t.gestures from project_servers s
       join tool_accounts t on t.id = s.tool_id where s.project_id = $1 order by s.opened_at, t.id`,
      [project.id],
    );
    const asks = await c.query<{
      id: string;
      server: string;
      gesture: string;
      kind: Gesture['kind'];
      arguments: Record<string, unknown>;
      reason: string;
      state: ProjectServersResponse['asks'][number]['state'];
      answer: string | null;
      asked_at: Date;
      decided_at: Date | null;
    }>(
      `select k.id, k.server, k.gesture, k.kind, k.arguments, k.reason, ${ASK_STATE} as state,
         left(k.answer, 2000) as answer, k.asked_at, k.decided_at
       from tool_asks k where k.project_id = $1
       order by (k.state = 'waiting') desc, coalesce(k.decided_at, k.asked_at) desc limit 30`,
      [project.id],
    );
    return {
      servers: servers.rows.map(({ tool_id, rules, exceptions, gestures }) => ({
        tool: tool_id,
        rules,
        gestures: (gestures ?? []).map((g) => ({
          name: g.name,
          title: g.title,
          description: g.description,
          kind: g.kind,
          level: levelOf(g, rules, exceptions),
          apart: Object.hasOwn(exceptions, g.name),
        })),
      })),
      asks: asks.rows.map((k) => ({
        id: k.id,
        server: k.server,
        gesture: k.gesture,
        kind: k.kind,
        arguments: k.arguments,
        reason: k.reason,
        state: k.state,
        answer: k.answer,
        askedAt: k.asked_at.toISOString(),
        decidedAt: k.decided_at?.toISOString() ?? null,
      })),
    };
  });
}

/**
 * Opens a server to a project's agent, or changes what is allowed there. What is not said stays as it
 * was. A request that waits for a gesture now closed is refused with it.
 */
export async function setServer(
  deps: Pick<ToolsDeps, 'db' | 'hosts'>,
  person: Person,
  slug: string,
  toolId: string,
  input: unknown,
): Promise<void> {
  const change = ServerChange.safeParse(input ?? {});
  if (!change.success) throw new AppError('tool_invalid', 422);
  const project = await findProject(deps.db, person.id, slug);
  const tool = await toolRow(deps.db, person, toolId);
  if (!hostOf(deps, tool.kind).server) throw new AppError('tool_invalid', 422);
  const gestures = tool.gestures ?? [];
  await withAccount(deps.db, person.id, async (c) => {
    // One change at a time for a project: two opened together must not pass the limit.
    await c.query('select 1 from projects where id = $1 for update', [project.id]);
    const open = await c.query<{ tool_id: string; rules: GestureRules; exceptions: Exceptions }>(
      'select tool_id, rules, exceptions from project_servers where project_id = $1',
      [project.id],
    );
    const before = open.rows.find((r) => r.tool_id === tool.id);
    if (!before && open.rows.length >= SERVERS_MAX) throw new AppError('servers_full', 409);
    const now = before?.rules ?? FIRST_RULES;
    const { read = now.read, write = now.write, delete: deletes = now.delete } = change.data.rules;
    const rules: GestureRules = { read, write, delete: deletes };
    // Those the server no longer has are forgotten, and nothing else than its gestures is kept.
    const exceptions = Object.fromEntries(
      Object.entries({ ...before?.exceptions, ...change.data.exceptions }).filter(
        ([name, level]) => level && gestures.some((g) => g.name === name),
      ),
    ) as Exceptions;
    await c.query(
      `insert into project_servers (project_id, account_id, tool_id, rules, exceptions)
       values ($1, $2, $3, $4, $5)
       on conflict (project_id, tool_id) do update set rules = excluded.rules,
         exceptions = excluded.exceptions`,
      [project.id, person.id, tool.id, JSON.stringify(rules), JSON.stringify(exceptions)],
    );
    await c.query(
      `update tool_asks set state = 'refused', decided_at = now()
       where project_id = $1 and tool_id = $2 and state = 'waiting' and gesture = any ($3::text[])`,
      [
        project.id,
        tool.id,
        gestures.filter((g) => levelOf(g, rules, exceptions) === 'closed').map((g) => g.name),
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: before ? 'project.server_changed' : 'project.server_opened',
      subject: project.slug,
      data: { server: tool.label, ...change.data },
    });
  });
}

/** The project's agent no longer uses this server; what it asked there is refused. */
export async function closeServer(
  deps: Pick<ToolsDeps, 'db'>,
  person: Person,
  slug: string,
  toolId: string,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  const tool = await toolRow(deps.db, person, toolId);
  await withAccount(deps.db, person.id, async (c) => {
    const closed = await c.query(
      'delete from project_servers where project_id = $1 and tool_id = $2',
      [project.id, tool.id],
    );
    if (!closed.rowCount) throw new AppError('not_found', 404);
    await c.query(
      `update tool_asks set state = 'refused', decided_at = now()
       where project_id = $1 and tool_id = $2 and state = 'waiting'`,
      [project.id, tool.id],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.server_closed',
      subject: project.slug,
      data: { server: tool.label },
    });
  });
}
