import { findProject } from '@pono/projects';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import {
  Decision,
  effectOf,
  gateOf,
  NewSpec,
  titleOf,
  type Answer,
  type Gate,
  type SpecState,
} from './domain.ts';
import type { SpecsWork, SpecWork } from './ports.ts';

export interface SpecsDeps {
  db: Database;
  work: SpecsWork;
  onFailure?: (code: string, error: unknown) => void;
}

interface Person {
  id: string;
  login: string;
}

export type Source = 'console' | 'assistant';

export interface Spec {
  id: string;
  projectSlug: string;
  number: string;
  branch: string;
  title: string;
  request: string;
  criteria: string[];
  tasks: string[];
  agent: 'claude' | 'codex';
  state: SpecState;
  position: number;
  prNumber: number | null;
  prUrl: string | null;
  failure: string | null;
  gate: Gate | null;
  lastWork: SpecWork | null;
  /** The agent's usage limit stopped the last work: when it lifts, if known (spec 017). */
  quota: { until: Date | null } | null;
  createdAt: Date;
  updatedAt: Date;
}

interface SpecRow {
  id: string;
  project_id: string;
  account_id: string;
  slug: string;
  number: string;
  branch: string;
  title: string;
  request: string;
  criteria: string[];
  tasks: string[];
  agent: 'claude' | 'codex';
  state: SpecState;
  position: number;
  pr_number: number | null;
  pr_url: string | null;
  failure: string | null;
  created_at: Date;
  updated_at: Date;
  version: number;
}

const COLUMNS = `s.id, s.project_id, s.account_id, p.slug, s.number, s.branch, s.title, s.request,
  s.criteria, s.tasks, s.agent, s.state, s.position, s.pr_number, s.pr_url, s.failure, s.created_at, s.updated_at, s.version`;

async function toSpec(deps: SpecsDeps, row: SpecRow): Promise<Spec> {
  const works = await deps.work.works(row.id);
  const lastWork = works[0] ?? null;
  const ended = Boolean(lastWork && !['starting', 'running'].includes(lastWork.state));
  return {
    id: row.id,
    projectSlug: row.slug,
    number: row.number,
    branch: row.branch,
    title: row.title,
    request: row.request,
    criteria: row.criteria,
    tasks: row.tasks,
    agent: row.agent,
    state: row.state,
    position: Number(row.position),
    prNumber: row.pr_number,
    prUrl: row.pr_url,
    failure: row.failure,
    gate: gateOf(row.state, ended),
    lastWork,
    quota:
      lastWork?.state === 'waiting_quota' && row.state === 'in_progress'
        ? { until: lastWork.resetsAt ?? null }
        : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function rowOf(db: Database, id: string): Promise<SpecRow | undefined> {
  return withSystem(db, async (c) => {
    const found = await c.query<SpecRow>(
      `select ${COLUMNS} from specs s join projects p on p.id = s.project_id where s.id = $1`,
      [id],
    );
    return found.rows[0];
  });
}

/** One of the person's specs; another account's is « not found ». */
async function ownRow(deps: SpecsDeps, person: Person, id: string): Promise<SpecRow> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError('not_found', 404);
  const row = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<SpecRow>(
      `select ${COLUMNS} from specs s join projects p on p.id = s.project_id
       where s.id = $1 and s.account_id = $2`,
      [id, person.id],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return row;
}

async function setState(
  db: Database,
  id: string,
  patch: { state?: SpecState; failure?: string | null; prNumber?: number; prUrl?: string },
) {
  await withSystem(db, (c) =>
    c.query(
      `update specs set state = coalesce($2, state), failure = $3,
         pr_number = coalesce($4, pr_number), pr_url = coalesce($5, pr_url), updated_at = now(), version = version + 1
       where id = $1`,
      [id, patch.state ?? null, patch.failure ?? null, patch.prNumber ?? null, patch.prUrl ?? null],
    ),
  );
}

async function journal(
  db: Database,
  row: { account_id: string; slug: string; id: string; number: string },
  actor: string,
  kind: string,
  data: Record<string, unknown> = {},
) {
  await withSystem(db, (c) =>
    recordJournal(c, {
      accountId: row.account_id,
      actor,
      kind,
      subject: row.slug,
      data: { spec: row.id, number: row.number, ...data },
    }),
  );
}

/**
 * A new spec. Launched by the person (her click is her word): validated at once and queued.
 * Proposed (by her assistant): it waits for her « yes ».
 */
export async function proposeSpec(
  deps: SpecsDeps,
  person: Person,
  slug: string,
  input: unknown,
  source: Source,
): Promise<Spec> {
  const parsed = NewSpec.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_spec', 400);
  const spec = parsed.data;
  const project = await findProject(deps.db, person.id, slug);
  const agents = await deps.work.agents(person.id);
  const agent = spec.agent ?? agents[0];
  if (!agent || !agents.includes(agent)) throw new AppError('agent_not_connected', 409);
  const taken = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ branch: string }>(
      'select branch from specs where project_id = $1',
      [project.id],
    );
    return found.rows.map((r) => r.branch);
  });
  const branch = await deps.work.nextBranch(project.id, spec.request, taken);
  const id = await withAccount(deps.db, person.id, async (c) => {
    const inserted = await c.query<{ id: string }>(
      `insert into specs (project_id, account_id, number, branch, title, request, criteria, tasks, agent, state, position)
       values ($1, $2, $3, $4, $5, $6, $7, $10, $8, $9,
         coalesce((select max(position) from specs where project_id = $1), 0) + 1)
       returning id`,
      [
        project.id,
        person.id,
        branch.slice(0, 3),
        branch,
        spec.title ?? titleOf(spec.request),
        spec.request,
        JSON.stringify(spec.criteria),
        agent,
        spec.launch ? 'validated' : 'proposed',
        JSON.stringify(spec.tasks),
      ],
    );
    const specId = inserted.rows[0]!.id;
    if (spec.launch) {
      await c.query(
        `insert into decisions (spec_id, account_id, gate, answer, actor, source)
         values ($1, $2, 'validate', 'yes', $3, $4)`,
        [specId, person.id, person.login, source],
      );
    }
    return specId;
  });
  const row = (await rowOf(deps.db, id))!;
  await journal(deps.db, row, person.login, spec.launch ? 'spec.validated' : 'spec.proposed', {
    source,
  });
  if (spec.launch) await pump(deps, project.id);
  return toSpec(deps, (await rowOf(deps.db, id))!);
}

/** The person's answer at the gate the spec waits at. */
export async function decideSpec(
  deps: SpecsDeps,
  person: Person,
  id: string,
  input: unknown,
  source: Source,
): Promise<Spec> {
  const parsed = Decision.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_decision', 400);
  const { answer, comment } = parsed.data;
  const row = await ownRow(deps, person, id);
  const current = await toSpec(deps, row);
  const effect = effectOf(current.gate, answer as Answer);
  if (!effect || !current.gate) throw new AppError('decision_not_allowed', 409);
  if (effect === 'continue' && !current.lastWork) throw new AppError('decision_not_allowed', 409);
  if (effect === 'continue' && (await deps.work.busy(row.project_id))) {
    throw new AppError('work_busy', 409);
  }
  // The state moves before any long step, and only if nobody moved it since it was read: two
  // decisions on the same spec (a double click, the assistant and the console) never both pass.
  const target: SpecState =
    effect === 'abandon'
      ? 'abandoned'
      : effect === 'queue'
        ? 'validated'
        : effect === 'continue'
          ? 'in_progress'
          : 'on_staging';
  const claimed = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update specs set state = $2, failure = null, updated_at = now(), version = version + 1
       where id = $1 and state = $3 and version = $4`,
      [id, target, row.state, row.version],
    );
    return updated.rowCount === 1;
  });
  if (!claimed) throw new AppError('decision_not_allowed', 409);
  await withAccount(deps.db, person.id, (c) =>
    c.query(
      `insert into decisions (spec_id, account_id, gate, answer, comment, actor, source)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, person.id, current.gate, answer, comment ?? null, person.login, source],
    ),
  );
  if (effect === 'abandon') {
    await journal(deps.db, row, person.login, 'spec.abandoned', { source });
  } else if (effect === 'queue') {
    await journal(deps.db, row, person.login, 'spec.validated', { source });
  } else if (effect === 'continue') {
    try {
      await deps.work.continue(person, current.lastWork!.id, comment!, {
        id: row.id,
        number: row.number,
        title: row.title,
        request: row.request,
        criteria: row.criteria,
        tasks: row.tasks,
      });
    } catch (error) {
      await setState(deps.db, id, {
        state: row.state,
        failure: (error as { code?: string }).code ?? 'start_failed',
      });
      throw error;
    }
    await journal(deps.db, row, person.login, 'spec.changes_requested', { source });
  } else if (effect === 'merge') {
    const merged = row.pr_number
      ? await deps.work
          .merge(row.project_id, row.pr_number)
          .catch(() => ({ merged: false, reason: 'merge_failed' }) as const)
      : ({ merged: false, reason: 'no_pull_request' } as const);
    if (merged.merged) {
      await journal(deps.db, row, person.login, 'spec.on_staging', { source });
    } else {
      // Back to review, with the reason the code host gave.
      await setState(deps.db, id, { state: 'to_review', failure: merged.reason });
      await journal(deps.db, row, person.login, 'spec.merge_refused', {
        source,
        code: merged.reason,
      });
    }
  }
  await pump(deps, row.project_id);
  return toSpec(deps, (await rowOf(deps.db, id))!);
}

/** Puts a validated spec first in the queue. */
export async function moveFirst(deps: SpecsDeps, person: Person, id: string): Promise<Spec> {
  const row = await ownRow(deps, person, id);
  if (row.state !== 'validated' && row.state !== 'proposed')
    throw new AppError('decision_not_allowed', 409);
  await withSystem(deps.db, (c) =>
    c.query(
      `update specs set position = (select min(position) from specs where project_id = $2) - 1,
         updated_at = now(), version = version + 1 where id = $1`,
      [id, row.project_id],
    ),
  );
  await journal(deps.db, row, person.login, 'spec.moved_first');
  return toSpec(deps, (await rowOf(deps.db, id))!);
}

/**
 * The queue: one spec at a time, from start to staging. When none is being built or reviewed, the
 * first validated one starts (so it starts from a staging that holds the previous one). Called on
 * events only (a launch, a validation, a decision, the end of a work), never on a timer.
 */
export async function pump(deps: SpecsDeps, projectId: string): Promise<void> {
  const blocking = await withSystem(deps.db, async (c) => {
    const found = await c.query(
      "select 1 from specs where project_id = $1 and state in ('in_progress', 'to_review')",
      [projectId],
    );
    return found.rowCount;
  });
  if (blocking || (await deps.work.busy(projectId))) return;
  const next = await withSystem(deps.db, async (c) => {
    const found = await c.query<SpecRow & { login: string }>(
      `select ${COLUMNS}, a.login from specs s join projects p on p.id = s.project_id
       join accounts a on a.id = s.account_id
       where s.project_id = $1 and s.state = 'validated' order by s.position limit 1`,
      [projectId],
    );
    return found.rows[0];
  });
  if (!next) return;
  try {
    await setState(deps.db, next.id, { state: 'in_progress' });
    await deps.work.start(
      { id: next.account_id, login: next.login },
      next.slug,
      { prompt: next.request, agent: next.agent },
      {
        id: next.id,
        number: next.number,
        title: next.title,
        request: next.request,
        criteria: next.criteria,
        tasks: next.tasks,
        branch: next.branch,
      },
    );
    await journal(deps.db, next, 'pono', 'spec.started');
  } catch (error) {
    // Not started (another work began, the sandbox failed): it stays first in the queue.
    deps.onFailure?.('spec_start_failed', error);
    await setState(deps.db, next.id, {
      state: 'validated',
      failure: (error as { code?: string }).code ?? 'start_failed',
    });
  }
}

/** A work ended: its spec goes to review when its commits became a pull request. */
export async function workEnded(
  deps: SpecsDeps,
  work: { id: string; specId: string | null },
): Promise<void> {
  if (!work.specId) return;
  const row = await rowOf(deps.db, work.specId);
  if (!row) return;
  const ended = (await deps.work.works(row.id)).find((w) => w.id === work.id);
  const delivery = ended?.delivery;
  if (row.state === 'in_progress' && delivery?.state === 'pushed' && delivery.prNumber) {
    await setState(deps.db, row.id, {
      state: 'to_review',
      prNumber: delivery.prNumber,
      ...(delivery.prUrl ? { prUrl: delivery.prUrl } : {}),
    });
    await journal(deps.db, row, 'pono', 'spec.to_review', { pr: delivery.prNumber });
  } else if (
    row.state === 'in_progress' &&
    ended?.state === 'done' &&
    delivery?.state === 'nothing' &&
    row.pr_number
  ) {
    // A follow-up that changed nothing (a check, a question): its pull request is still there to
    // review, so the person keeps « yes » (013b, E8: a verification left the spec stuck).
    await setState(deps.db, row.id, { state: 'to_review' });
    await journal(deps.db, row, 'pono', 'spec.to_review', { pr: row.pr_number, unchanged: true });
  }
  await pump(deps, row.project_id);
}

/** The code host merged or closed a spec's pull request (webhook). */
export async function pullRequestClosed(
  deps: SpecsDeps,
  event: { fullName: string; branch: string; merged: boolean },
): Promise<void> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<SpecRow>(
      `select ${COLUMNS} from specs s join projects p on p.id = s.project_id
       join project_resources r on r.project_id = s.project_id and r.step = 'repository'
       where r.external_id = $1 and s.branch = $2`,
      [event.fullName, event.branch],
    );
    return found.rows[0];
  });
  if (!row || row.state === 'on_staging' || row.state === 'abandoned') return;
  const state: SpecState = event.merged ? 'on_staging' : 'abandoned';
  await setState(deps.db, row.id, { state });
  await journal(deps.db, row, 'pono', `spec.${state}`, { source: 'code_host' });
  await pump(deps, row.project_id);
}

export async function listSpecs(deps: SpecsDeps, person: Person, slug: string): Promise<Spec[]> {
  const project = await findProject(deps.db, person.id, slug);
  const rows = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<SpecRow>(
      `select ${COLUMNS} from specs s join projects p on p.id = s.project_id
       where s.account_id = $1 and s.project_id = $2
       order by case s.state when 'in_progress' then 0 when 'to_review' then 1 when 'proposed' then 2
         when 'validated' then 3 else 4 end, s.position, s.created_at desc
       limit 100`,
      [person.id, project.id],
    );
    return found.rows;
  });
  return Promise.all(rows.map((row) => toSpec(deps, row)));
}

export interface DecisionRecord {
  gate: Gate;
  answer: Answer;
  comment: string | null;
  actor: string;
  source: Source;
  at: Date;
}

export async function specOf(
  deps: SpecsDeps,
  person: Person,
  id: string,
): Promise<{
  spec: Spec;
  works: SpecWork[];
  decisions: DecisionRecord[];
  checks: { state: 'none' | 'pending' | 'success' | 'failure'; url: string | null } | null;
}> {
  const row = await ownRow(deps, person, id);
  const decisions = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<DecisionRecord>(
      `select gate, answer, comment, actor, source, at from decisions
       where spec_id = $1 and account_id = $2 order by at`,
      [id, person.id],
    );
    return found.rows;
  });
  // Read at the code host now that someone looks; a failure there never hides the spec.
  const checks = row.pr_number
    ? await deps.work.checks(row.project_id, row.pr_number).catch(() => null)
    : null;
  return { spec: await toSpec(deps, row), works: await deps.work.works(id), decisions, checks };
}
