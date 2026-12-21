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
  /** Pono just made the spec wait for the person (spec 027): one e-mail may go. Never awaited long. */
  onWaiting?: (event: { accountId: string; specId: string }) => Promise<unknown>;
}

/** Tells the inbox a spec now waits for the person's word; a failure changes nothing. */
async function waiting(deps: SpecsDeps, row: { account_id: string; id: string }) {
  await deps.onWaiting?.({ accountId: row.account_id, specId: row.id }).catch(() => undefined);
}

interface Person {
  id: string;
  login: string;
}

export type Source = 'console' | 'assistant';
/** Who proposes: the person through a door, or the review of the spec before (spec 019). */
type ProposedFrom = Source | 'review';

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
  /** The separate verifier's verdict on the last delivery (spec 018). */
  verdict: SpecVerdict | null;
  /** The review once on staging (spec 019). */
  review: SpecReview | null;
  proposedBy: 'person' | 'review';
  createdAt: Date;
  updatedAt: Date;
}

export interface SpecReview {
  state: 'running' | 'done' | 'unreadable';
  summary: string | null;
  lessons: string[];
  planChanges: string[];
  next: { id: string; number: string; title: string } | null;
  at: Date;
}

/** What the review session answered, read by the work feature. */
export interface ReviewAnswer {
  summary: string;
  lessons: string[];
  planChanges: string[];
  next: { title: string; request: string; criteria: string[]; tasks: string[] } | null;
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
  ci_retries: number;
  ci_red: { failed: string[]; retries: number } | null;
  proposed_by: 'person' | 'review';
}

const COLUMNS = `s.id, s.project_id, s.account_id, p.slug, s.number, s.branch, s.title, s.request,
  s.criteria, s.tasks, s.agent, s.state, s.position, s.pr_number, s.pr_url, s.failure, s.created_at, s.updated_at, s.version,
  s.ci_retries, s.ci_red, s.proposed_by`;

export interface SpecVerdict {
  state: 'running' | 'done' | 'unreadable';
  items: { criterion: number; verdict: 'pass' | 'fail' | 'unclear'; reason: string }[];
  at: Date;
}

async function verdictOf(db: Database, specId: string, works: readonly SpecWork[]) {
  const found = await withSystem(db, (c) =>
    c.query<{
      state: SpecVerdict['state'];
      items: SpecVerdict['items'];
      created_at: Date;
      updated_at: Date;
    }>(
      'select state, items, created_at, updated_at from verdicts where spec_id = $1 order by created_at desc limit 1',
      [specId],
    ),
  );
  const v = found.rows[0];
  if (!v) return null;
  // While the agent works, or once it delivered newer commits, the verdict says nothing of the code
  // as it is now. A follow-up that changed nothing keeps it.
  const live = works[0] && ['starting', 'running'].includes(works[0].state);
  const pushed = works.find((w) => w.delivery?.state === 'pushed');
  if (live || (pushed && v.created_at < pushed.createdAt)) return null;
  return { state: v.state, items: v.items, at: v.updated_at };
}

async function reviewOf(db: Database, specId: string): Promise<SpecReview | null> {
  const found = await withSystem(db, (c) =>
    c.query<{
      state: SpecReview['state'];
      summary: string | null;
      lessons: string[];
      plan_changes: string[];
      next_id: string | null;
      next_number: string | null;
      next_title: string | null;
      updated_at: Date;
    }>(
      `select r.state, r.summary, r.lessons, r.plan_changes, n.id as next_id, n.number as next_number,
         n.title as next_title, r.updated_at
       from reviews r left join specs n on n.id = r.next_spec_id
       where r.spec_id = $1 order by r.created_at desc limit 1`,
      [specId],
    ),
  );
  const r = found.rows[0];
  if (!r) return null;
  return {
    state: r.state,
    summary: r.summary,
    lessons: r.lessons,
    planChanges: r.plan_changes,
    next:
      r.next_id && r.next_number && r.next_title
        ? { id: r.next_id, number: r.next_number, title: r.next_title }
        : null,
    at: r.updated_at,
  };
}

async function toSpec(deps: SpecsDeps, row: SpecRow): Promise<Spec> {
  const works = await deps.work.works(row.id);
  const lastWork = works[0] ?? null;
  const verdict = await verdictOf(deps.db, row.id, works);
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
    verdict,
    review: row.state === 'on_staging' ? await reviewOf(deps.db, row.id) : null,
    proposedBy: row.proposed_by,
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
  source: ProposedFrom,
): Promise<Spec> {
  const parsed = NewSpec.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_spec', 400);
  // A review never validates (B3): what it proposes waits for the person's « yes ».
  const spec = source === 'review' ? { ...parsed.data, launch: false } : parsed.data;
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
      `insert into specs (project_id, account_id, number, branch, title, request, criteria, tasks, agent, state, position, proposed_by)
       values ($1, $2, $3, $4, $5, $6, $7, $10, $8, $9,
         coalesce((select max(position) from specs where project_id = $1), 0) + 1, $11)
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
        source === 'review' ? 'review' : 'person',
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
  await journal(
    deps.db,
    row,
    source === 'review' ? 'pono' : person.login,
    spec.launch ? 'spec.validated' : 'spec.proposed',
    { source },
  );
  if (spec.launch) await pump(deps, project.id);
  // Only what Pono proposes wakes the person: what she proposed herself, she already knows.
  if (source === 'review') await waiting(deps, row);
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
    await releaseBranch(deps, row, false);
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
      // Before the next spec starts (pump): the staging database has few branches.
      await releaseBranch(deps, row, true);
      await reviewSpec(deps, row);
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

/** The branch's database goes as soon as Pono itself closes the branch (spec 024d). */
async function releaseBranch(
  deps: SpecsDeps,
  row: { id: string; project_id: string; branch: string },
  merged: boolean,
) {
  await deps.work.release?.(row.project_id, row.branch).catch(() => undefined);
  await closeLooks(deps, row.id, merged);
}

/** Merged, the spec's page captures become staging's; abandoned, they go (spec 024e). */
async function closeLooks(deps: SpecsDeps, specId: string, merged: boolean) {
  await deps.work.looks?.(specId, merged).catch(() => undefined);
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

/**
 * Once at start (spec 024d): a queue whose first spec could not start (a full database host, a
 * sandbox that failed) is tried again, after the previous works are reattached. Never on a timer.
 */
export async function resumeQueues(deps: SpecsDeps): Promise<number> {
  const projects = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ project_id: string }>(
      "select distinct project_id from specs where state = 'validated'",
    );
    return found.rows.map((r) => r.project_id);
  });
  for (const projectId of projects) await pump(deps, projectId);
  return projects.length;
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
    // The e-mail waits for the verdict when a verifier runs, to say it (spec 027).
    if (!(await verifySpec(deps, row))) await waiting(deps, row);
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
  // The agent stopped without delivering (a failure, nothing to push): the spec waits for the
  // person's « change » or « abandon » (spec 027). The inbox skips a work waiting for its quota.
  const after = await rowOf(deps.db, row.id);
  if (after?.state === 'in_progress' && ended && !['starting', 'running'].includes(ended.state)) {
    await waiting(deps, after);
  }
  await pump(deps, row.project_id);
}

/** Starts the separate verifier on a delivered spec (spec 018); never blocks the review. */
async function verifySpec(deps: SpecsDeps, row: SpecRow): Promise<boolean> {
  if (!deps.work.verify || !row.criteria.length) return false;
  const login = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ login: string }>('select login from accounts where id = $1', [
      row.account_id,
    ]);
    return found.rows[0]?.login;
  });
  if (!login) return false;
  const started = await deps.work
    .verify(
      { id: row.account_id, login },
      { slug: row.slug, specId: row.id, criteria: row.criteria },
    )
    .catch(() => null);
  if (!started) return false;
  await withSystem(deps.db, (c) =>
    c.query('insert into verdicts (spec_id, account_id, work_id) values ($1, $2, $3)', [
      row.id,
      row.account_id,
      started.workId,
    ]),
  );
  return true;
}

/** The verifier answered (spec 018): its verdict is kept; the journal keeps only the counts. */
export async function verdictGiven(
  deps: SpecsDeps,
  verified: { workId: string; specId: string; items: SpecVerdict['items'] | null },
): Promise<void> {
  const row = await rowOf(deps.db, verified.specId);
  if (!row) return;
  const updated = await withSystem(deps.db, (c) =>
    c.query(
      `update verdicts set state = $2, items = $3, updated_at = now() where work_id = $1 and spec_id = $4`,
      [
        verified.workId,
        verified.items ? 'done' : 'unreadable',
        JSON.stringify(verified.items ?? []),
        verified.specId,
      ],
    ),
  );
  if (!updated.rowCount) return;
  // A red CI that came while the verifier ran is handled now that the agent is free.
  if (row.ci_red) await ciRed(deps, row, row.ci_red);
  const count = (v: string) => (verified.items ?? []).filter((i) => i.verdict === v).length;
  await journal(deps.db, row, 'pono', 'spec.verified', {
    pass: count('pass'),
    fail: count('fail'),
    unclear: count('unclear'),
    readable: Boolean(verified.items),
  });
  if (row.state === 'to_review') await waiting(deps, row);
}

/** What the agent is told when the checks of its pull request ended red (spec 018). */
export function ciPrompt(failed: readonly string[]): string {
  return `The checks of the pull request ended red${failed.length ? ` (${failed.join(', ')})` : ''}. Run the project's checks yourself (install, lint, typecheck, build, test, as the project defines them), find why they fail, and fix the code. Never change the CI workflow files.`;
}

/**
 * A spec's checks ended red (spec 018, C3 of 17 December): the agent resumes on the same branch,
 * at most as many times as the method says; then the spec says the CI is still red. Never blocks
 * the person: they can still say « yes », « change » or « abandon ».
 */
export async function checksFailed(
  deps: SpecsDeps,
  event: { fullName: string; branch: string; failed: string[]; retries: number },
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
  if (!row || row.state !== 'to_review') return;
  await ciRed(deps, row, { failed: event.failed, retries: event.retries });
}

async function ciRed(
  deps: SpecsDeps,
  row: SpecRow,
  red: { failed: string[]; retries: number },
): Promise<void> {
  // The verifier is running: the red CI waits for its end (no polling, its end calls back).
  if (await deps.work.busy(row.project_id)) {
    await withSystem(deps.db, (c) =>
      c.query('update specs set ci_red = $2 where id = $1', [row.id, JSON.stringify(red)]),
    );
    return;
  }
  if (row.ci_retries >= red.retries) {
    await withSystem(deps.db, (c) =>
      c.query(
        "update specs set ci_red = null, failure = 'ci_red', updated_at = now() where id = $1",
        [row.id],
      ),
    );
    await journal(deps.db, row, 'pono', 'spec.ci_red', { retries: row.ci_retries });
    return;
  }
  const works = await deps.work.works(row.id);
  const last = works[0];
  const claimed = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update specs set state = 'in_progress', ci_retries = ci_retries + 1, ci_red = null,
         failure = null, updated_at = now(), version = version + 1
       where id = $1 and state = 'to_review' and version = $2`,
      [row.id, row.version],
    );
    return updated.rowCount === 1;
  });
  if (!claimed || !last) return;
  const login = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ login: string }>('select login from accounts where id = $1', [
      row.account_id,
    ]);
    return found.rows[0]?.login ?? 'pono';
  });
  try {
    await deps.work.continue({ id: row.account_id, login }, last.id, ciPrompt(red.failed), {
      id: row.id,
      number: row.number,
      title: row.title,
      request: row.request,
      criteria: row.criteria,
      tasks: row.tasks,
    });
    await journal(deps.db, row, 'pono', 'spec.ci_retry', {
      retry: row.ci_retries + 1,
      of: red.retries,
    });
  } catch (error) {
    await setState(deps.db, row.id, {
      state: 'to_review',
      failure: (error as { code?: string }).code ?? 'start_failed',
    });
  }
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
  await closeLooks(deps, row.id, state === 'on_staging');
  if (state === 'on_staging') await reviewSpec(deps, row);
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

async function loginOf(db: Database, accountId: string): Promise<string | undefined> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ login: string }>('select login from accounts where id = $1', [
      accountId,
    ]);
    return found.rows[0]?.login;
  });
}

/** The verdict in words for the review (what the separate verifier said, criterion by criterion). */
function verdictWords(verdict: SpecVerdict | null, criteria: readonly string[]): string | null {
  if (!verdict || verdict.state !== 'done') return null;
  return verdict.items
    .map((i) => `(${i.criterion}) ${criteria[i.criterion - 1] ?? ''}: ${i.verdict}. ${i.reason}`)
    .join(' ');
}

/**
 * Starts the review of a spec now on staging (spec 019, C6 of 17 December). Never blocks: when the
 * review cannot run, nothing waits on it.
 */
async function reviewSpec(deps: SpecsDeps, row: SpecRow): Promise<void> {
  if (!deps.work.review) return;
  const login = await loginOf(deps.db, row.account_id);
  if (!login) return;
  const works = await deps.work.works(row.id);
  const verdict = await verdictOf(deps.db, row.id, works);
  const started = await deps.work
    .review(
      { id: row.account_id, login },
      {
        slug: row.slug,
        specId: row.id,
        spec: {
          number: row.number,
          title: row.title,
          request: row.request,
          criteria: row.criteria,
        },
        verdict: verdictWords(verdict, row.criteria),
      },
    )
    .catch((error: unknown) => {
      deps.onFailure?.('review_start_failed', error);
      return null;
    });
  if (!started) return;
  await withSystem(deps.db, (c) =>
    c.query('insert into reviews (spec_id, account_id, work_id) values ($1, $2, $3)', [
      row.id,
      row.account_id,
      started.workId,
    ]),
  );
  await journal(deps.db, row, 'pono', 'spec.review_started');
}

/**
 * The review answered (spec 019): kept with the spec; with `propose`, the next spec is proposed and
 * waits for the person's « yes » (B3: a loop never validates). The journal keeps only counts.
 */
export async function reviewGiven(
  deps: SpecsDeps,
  given: { workId: string; specId: string; answer: ReviewAnswer | null; propose: boolean },
): Promise<void> {
  const row = await rowOf(deps.db, given.specId);
  if (!row) return;
  const a = given.answer;
  const updated = await withSystem(deps.db, (c) =>
    c.query(
      `update reviews set state = $3, summary = $4, lessons = $5, plan_changes = $6, updated_at = now()
       where work_id = $1 and spec_id = $2 and state = 'running'`,
      [
        given.workId,
        given.specId,
        a ? 'done' : 'unreadable',
        a?.summary ?? null,
        JSON.stringify(a?.lessons ?? []),
        JSON.stringify(a?.planChanges ?? []),
      ],
    ),
  );
  if (!updated.rowCount) return;
  let next: string | null = null;
  if (a?.next && given.propose) {
    const login = await loginOf(deps.db, row.account_id);
    const proposed = login
      ? await proposeSpec(
          deps,
          { id: row.account_id, login },
          row.slug,
          {
            title: a.next.title,
            request: nextRequest(a),
            criteria: a.next.criteria,
            tasks: a.next.tasks,
            agent: row.agent,
          },
          'review',
        ).catch((error: unknown) => {
          deps.onFailure?.('review_propose_failed', error);
          return null;
        })
      : null;
    if (proposed) {
      next = proposed.id;
      await withSystem(deps.db, (c) =>
        c.query('update reviews set next_spec_id = $2 where work_id = $1', [given.workId, next]),
      );
    }
  }
  await journal(deps.db, row, 'pono', 'spec.reviewed', {
    readable: Boolean(a),
    lessons: a?.lessons.length ?? 0,
    planChanges: a?.planChanges.length ?? 0,
    proposed: Boolean(next),
  });
  await pump(deps, row.project_id);
}

/**
 * The next spec's request: the review writes it in the spec's language, with the lessons and plan
 * changes to write; Pono adds them only when the review forgot to mention the files.
 */
export function nextRequest(answer: ReviewAnswer): string {
  const next = answer.next!;
  const parts = [next.request.trim()];
  if (answer.planChanges.length && !next.request.includes('plan.yaml'))
    parts.push(`Also adjust the plan (.pono/plan.yaml): ${answer.planChanges.join(' ')}`);
  if (answer.lessons.length && !next.request.includes('LEARNINGS.md'))
    parts.push(`Also add to LEARNINGS.md: ${answer.lessons.join(' ')}`);
  return parts.join('\n\n').slice(0, 4000);
}
