import {
  FIRST_AGENT,
  isIncluded,
  type CodingAgent,
  type CriterionVerdict,
  type SpecPass,
  type SpecStep,
  type StepFinding,
} from '@pono/contracts';
import { findProject } from '@pono/projects';
import {
  AppError,
  createFollowers,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
} from '@pono/platform';
import {
  catchUpPrompt,
  Decision,
  effectOf,
  freeAgent,
  gateOf,
  MAX_MEMBER_PROPOSALS,
  MAX_OPEN,
  MAX_RESUMES,
  NewSpec,
  interruptedAsk,
  resumeHour,
  resumePrompt,
  startHour,
  StartOn,
  titleOf,
  type AgentLimit,
  type Answer,
  type Gate,
  type SpecState,
} from './domain.ts';
import type {
  ChangedFiles,
  SpecBrief,
  SpecsAutonomy,
  SpecsSteps,
  SpecsWork,
  SpecWork,
} from './ports.ts';
import { sentBack } from './domain-passes.ts';
import { keepPass, passesOf } from './passes.ts';

export interface SpecsDeps {
  db: Database;
  work: SpecsWork;
  /** The person's settings (spec 035); without them, Pono proposes and starts nothing itself. */
  autonomy?: SpecsAutonomy;
  /** The project's checks (spec 050); without them, only the verifier runs, and it only tells. */
  steps?: SpecsSteps;
  onFailure?: (code: string, error: unknown) => void;
  /** Pono just made the spec wait for the person (spec 027): one e-mail may go. Never awaited long. */
  onWaiting?: (event: { accountId: string; specId: string }) => Promise<unknown>;
  /** A spec reached staging (spec 025): the test release follows. Its failure changes nothing here. */
  onStaging?: (projectId: string) => Promise<unknown>;
  /** A spec was abandoned: what it was for is not wanted (spec 028). */
  onAbandoned?: (projectId: string) => Promise<unknown>;
  /** Asks for `wakeSpecs` at that hour (spec 037): one alarm in memory, no polling. */
  wakeAt?: (at: Date) => void;
}

/** Tells the inbox a spec now waits for the person's word; a failure changes nothing. */
async function waiting(deps: SpecsDeps, row: { account_id: string; id: string }) {
  await deps.onWaiting?.({ accountId: row.account_id, specId: row.id }).catch(() => undefined);
}

async function onAbandoned(deps: SpecsDeps, projectId: string) {
  await deps
    .onAbandoned?.(projectId)
    .catch((error: unknown) => deps.onFailure?.('abandon_follow_failed', error));
}

async function onStaging(deps: SpecsDeps, projectId: string) {
  await deps
    .onStaging?.(projectId)
    .catch((error: unknown) => deps.onFailure?.('release_follow_failed', error));
}

interface Person {
  id: string;
  login: string;
}

export type Source = 'console' | 'assistant';
/**
 * Who proposes: the person through a door, the review of the spec before (019), what broke online
 * (028), a contributor of the project (039), what came from outside (049), a check that failed on the test release (051).
 */
type ProposedFrom =
  | Source
  | 'review'
  | 'routine'
  | 'production'
  | 'member'
  | 'loop'
  | 'instruction'
  | 'goal'
  | 'issue'
  | 'bell'
  | 'check';

/** What the person wrote themselves says how far Pono goes with its specs. */
const HAS_LEVEL: readonly string[] = ['loop', 'instruction', 'goal', 'bell'];

export interface Spec {
  id: string;
  projectSlug: string;
  number: string;
  branch: string;
  title: string;
  request: string;
  criteria: string[];
  tasks: string[];
  agent: CodingAgent;
  state: SpecState;
  position: number;
  prNumber: number | null;
  prUrl: string | null;
  failure: string | null;
  gate: Gate | null;
  lastWork: SpecWork | null;
  /**
   * The agent's usage limit stopped the last work: when it lifts, if known (spec 017), and when Pono
   * starts it again by itself (spec 037; null: the person decides).
   */
  quota: { until: Date | null; resumesAt: Date | null } | null;
  /** The person chose when it may start (spec 053). */
  notBefore: Date | null;
  /** The person cut the dates of this project: only their word starts it (spec 056). */
  dateOff: boolean;
  /** Everything is good, only the code host's checks are awaited: Pono puts it in test itself (057). */
  accepting: boolean;
  /** A proposed spec Pono starts by itself, or why it waits for the person instead (spec 035). */
  autostart: { at: Date | null; held: 'no_window' | 'budget' | null } | null;
  /** The separate verifier's verdict on the last delivery (spec 018). */
  verdict: SpecVerdict | null;
  /** The other checks of the last delivery (spec 050). */
  steps: SpecStep[];
  /** The passes of the quality loop since the person's last word (spec 070). */
  passes: SpecPass[];
  /** The review once on staging (spec 019). */
  review: SpecReview | null;
  proposedBy:
    | 'person'
    | 'review'
    | 'routine'
    | 'production'
    | 'member'
    | 'loop'
    | 'instruction'
    | 'goal'
    | 'issue'
    | 'bell'
    | 'check';
  /** The contributor who proposed it (spec 039); null once their account is gone. */
  proposer: string | null;
  /** Needs nothing from the specs still open: it does not wait for them (spec 038). */
  independent: boolean;
  /** Something was asked while the agent was busy: it goes as soon as the agent is free (038). */
  askWaiting: boolean;
  /** The agent brings what reached staging meanwhile into the branch, then it is read again (038). */
  catchingUp: boolean;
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
  agent: CodingAgent;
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
  proposed_by:
    | 'person'
    | 'review'
    | 'routine'
    | 'production'
    | 'member'
    | 'loop'
    | 'instruction'
    | 'goal'
    | 'issue'
    | 'bell'
    | 'check';
  loop_level: 'propose' | 'build' | null;
  proposed_member: string | null;
  resume_at: Date | null;
  resumes: number;
  autonomy: boolean;
  starts_at: Date | null;
  not_before: Date | null;
  /** Pono puts it in test once the code host's checks end; after that hour, the person decides (057). */
  accept_by: Date | null;
  held: 'no_window' | 'budget' | null;
  independent: boolean;
  ask: string | null;
  due: 'verify' | 'review' | null;
  /** The checks the last delivery still has to go through, in order (spec 050). */
  steps_left: string[];
  catching_up: boolean;
  /** The person decided on it at least once: from then on, it is not Pono's own work. */
  decided: boolean;
}

const COLUMNS = `s.id, s.project_id, s.account_id, p.slug, s.number, s.branch, s.title, s.request,
  s.criteria, s.tasks, s.agent, s.state, s.position, s.pr_number, s.pr_url, s.failure, s.created_at, s.updated_at, s.version,
  s.ci_retries, s.ci_red, s.proposed_by, s.proposed_member, s.loop_level, s.resume_at, s.resumes, s.autonomy, s.starts_at, s.held,
  s.independent, s.ask, s.due, s.steps_left, s.catching_up, s.not_before, s.accept_by,
  exists (select 1 from decisions d where d.spec_id = s.id) as decided`;

export interface SpecVerdict {
  state: 'running' | 'done' | 'unreadable';
  items: CriterionVerdict[];
  /** The verification, whose captures the person may look at (spec 038c). */
  workId: string | null;
  at: Date;
}

async function verdictOf(db: Database, specId: string, works: readonly SpecWork[]) {
  const found = await withSystem(db, (c) =>
    c.query<{
      state: SpecVerdict['state'];
      items: SpecVerdict['items'];
      work_id: string | null;
      created_at: Date;
      updated_at: Date;
      broken: string[];
    }>(
      'select state, items, broken, work_id, created_at, updated_at from verdicts where spec_id = $1 order by created_at desc limit 1',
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
  return {
    state: v.state,
    items: v.items,
    broken: v.broken,
    workId: v.work_id,
    at: v.updated_at,
  };
}

/** What the sessions of the checks found on the code as it is now, in the order they ran (050). */
async function stepsOf(
  db: Database,
  specId: string,
  works: readonly SpecWork[],
): Promise<SpecStep[]> {
  const live = works[0] && ['starting', 'running'].includes(works[0].state);
  if (live) return [];
  const pushed = works.find((w) => w.delivery?.state === 'pushed');
  const found = await withSystem(db, (c) =>
    c.query<Omit<SpecStep, 'at'> & { created_at: Date; updated_at: Date }>(
      `select * from (select distinct on (step) step as id, state, findings, audited, created_at, updated_at
         from step_runs where spec_id = $1 order by step, created_at desc) r order by created_at`,
      [specId],
    ),
  );
  return found.rows
    .filter((r) => !pushed || r.created_at >= pushed.createdAt)
    .map(({ id, state, findings, audited, updated_at }) => ({
      id,
      state,
      findings,
      audited,
      at: updated_at.toISOString(),
    }));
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
  const passes = await passesOf(deps.db, row.id);
  const ended =
    Boolean(lastWork && !['starting', 'running'].includes(lastWork.state)) &&
    !sentBack(passes.at(-1)?.ended === 'correct' ? passes.at(-1)!.at : null, lastWork?.endedAt) &&
    // Asked for a change, the agent takes a moment to begin again (076).
    !(row.failure === null && sentBack(await askedAt(deps.db, row.id), lastWork?.endedAt));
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
    gate: gateOf(row.state, ended, row.ask !== null),
    lastWork,
    quota:
      lastWork?.state === 'waiting_quota' && row.state === 'in_progress' && row.ask === null
        ? { until: lastWork.resetsAt ?? null, resumesAt: row.resume_at }
        : null,
    autostart:
      row.state === 'proposed' && (row.starts_at || row.held)
        ? { at: row.starts_at, held: row.held }
        : null,
    // Where the journeys broke is for the agent, not for the person's page.
    verdict: verdict && {
      state: verdict.state,
      items: verdict.items,
      workId: verdict.workId,
      at: verdict.at,
    },
    steps: await stepsOf(deps.db, row.id, works),
    passes,
    review: row.state === 'on_staging' ? await reviewOf(deps.db, row.id) : null,
    proposedBy: row.proposed_by,
    proposer: row.proposed_member ? ((await loginOf(deps.db, row.proposed_member)) ?? null) : null,
    independent: row.independent,
    askWaiting: row.ask !== null,
    notBefore: row.state === 'validated' ? row.not_before : null,
    dateOff:
      row.state === 'validated' &&
      row.not_before !== null &&
      (await rulesOf(deps, row.project_id)).listens?.plan === false,
    accepting: row.state === 'to_review' && row.accept_by !== null,
    catchingUp: row.catching_up && row.state === 'in_progress',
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

/** What the agent is told about the spec, again at each relaunch. */
const briefOf = (row: SpecRow): SpecBrief => ({
  id: row.id,
  number: row.number,
  title: row.title,
  request: row.request,
  criteria: row.criteria,
  tasks: row.tasks,
});

/** When the person last asked for a change on a spec. */
async function askedAt(db: Database, id: string): Promise<string | null> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ at: Date | null }>(
      "select max(at) as at from decisions where spec_id = $1 and answer = 'change'",
      [id],
    );
    return found.rows[0]?.at?.toISOString() ?? null;
  });
}

/** What the person said when deciding on a spec, oldest first: it settles what the checks find. */
async function wordsOf(db: Database, id: string): Promise<string[]> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ answer: string; comment: string }>(
      `select answer, comment from decisions where spec_id = $1 and comment is not null
       order by at desc limit 6`,
      [id],
    );
    return found.rows.reverse().map((d) => `${d.answer}: ${d.comment.slice(0, 1000)}`);
  });
}

async function setAgent(db: Database, id: string, agent: CodingAgent) {
  await withSystem(db, (c) => c.query('update specs set agent = $2 where id = $1', [id, agent]));
}

/** The spec's agent, or another linked one when the person no longer has it (spec 025). */
async function linkedAgent(
  deps: SpecsDeps,
  row: { id: string; account_id: string; agent: CodingAgent },
): Promise<CodingAgent> {
  const agents = await deps.work.agents(row.account_id);
  const agent = agents.includes(row.agent) ? row.agent : (agents[0] ?? row.agent);
  if (agent !== row.agent) await setAgent(deps.db, row.id, agent);
  return agent;
}

/** Who looks at a spec: told in memory, the page reads again (076). */
const followers = createFollowers();
export const followSpec = followers.follow;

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
  followers.moved(id);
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
  followers.moved(row.id);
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
  /** The contributor's account, when the source is « member »; `person` is always the owner. */
  member?: string,
  /** How far the loop or the goal that proposes it may go (specs 042, 043). */
  loopLevel?: 'propose' | 'build',
): Promise<Spec> {
  const parsed = NewSpec.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_spec', 400);
  if ((source === 'member') !== (member !== undefined)) throw new AppError('invalid_spec', 400);
  // Neither a review, a routine nor a member validates (B3): what they propose waits for the « yes ».
  const own = source !== 'console' && source !== 'assistant';
  const spec = own ? { ...parsed.data, launch: false } : parsed.data;
  const project = await findProject(deps.db, person.id, slug);
  if (source === 'routine' && (await rulesOf(deps, project.id)).level === 'signal')
    throw new AppError('autonomy_signal', 409);
  const agents = await agentsFor(deps, person.id, project.id);
  // A member never learns which agents the owner has: without any, the owner links one to say yes.
  const agent = spec.agent ?? agents[0] ?? (source === 'member' ? FIRST_AGENT : undefined);
  if (!agent || (source !== 'member' && !agents.includes(agent)))
    throw new AppError('agent_not_connected', 409);
  const taken = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ branch: string }>(
      'select branch from specs where project_id = $1',
      [project.id],
    );
    return found.rows.map((r) => r.branch);
  });
  const branch = await deps.work.nextBranch(project.id, spec.request, taken);
  const id = await withAccount(deps.db, person.id, async (c) => {
    if (member) {
      await c.query('select 1 from projects where id = $1 for update', [project.id]);
      const waitingYes = await c.query<{ n: number }>(
        `select count(*)::int as n from specs
         where project_id = $1 and proposed_member = $2 and state = 'proposed'`,
        [project.id, member],
      );
      if (waitingYes.rows[0]!.n >= MAX_MEMBER_PROPOSALS)
        throw new AppError('too_many_proposals', 409);
    }
    if (source === 'routine') {
      // One spec at a time (036): two runs at once wait for each other here, the second is refused.
      // Specs still to review let only an independent one through, up to MAX_OPEN (038).
      await c.query('select 1 from projects where id = $1 for update', [project.id]);
      const active = await c.query<{ first: boolean; open: number }>(
        `select count(*) filter (where state <> 'to_review') > 0 as first,
           (count(*) filter (where state = 'to_review'))::int as open
         from specs where project_id = $1
           and state in ('proposed', 'validated', 'in_progress', 'to_review')
           -- What a member proposed never holds the owner's own work back (039).
           and not (state = 'proposed' and proposed_by = 'member')`,
        [project.id],
      );
      const { first, open } = active.rows[0]!;
      if (first || open >= MAX_OPEN || (open > 0 && !spec.independent))
        throw new AppError('spec_active', 409);
    }
    const inserted = await c.query<{ id: string }>(
      `insert into specs (project_id, account_id, number, branch, title, request, criteria, tasks, agent, state, position, proposed_by, independent, proposed_member, loop_level)
       values ($1, $2, $3, $4, $5, $6, $7, $10, $8, $9,
         coalesce((select max(position) from specs where project_id = $1), 0) + 1, $11, $12, $13, $14)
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
        own ? source : 'person',
        spec.independent,
        member ?? null,
        HAS_LEVEL.includes(source) ? (loopLevel ?? 'propose') : null,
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
    source === 'member' ? 'member' : own ? 'pono' : person.login,
    spec.launch ? 'spec.validated' : 'spec.proposed',
    { source },
  );
  if (spec.launch) await pump(deps, project.id);
  // Only what Pono proposes wakes the person: what she proposed herself, she already knows.
  // With the level « build », Pono starts it itself in a window instead (spec 035).
  if (own && !(await autoStart(deps, id))) await waiting(deps, row);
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
  const effect = effectOf(current.gate, answer as Answer, row.state === 'in_progress');
  if (!effect || (!current.gate && effect !== 'say'))
    throw new AppError('decision_not_allowed', 409);
  if (effect === 'continue' && !current.lastWork) throw new AppError('decision_not_allowed', 409);
  // The state moves before any long step, and only if nobody moved it since it was read: two
  // decisions on the same spec (a double click, the assistant and the console) never both pass.
  const target: SpecState =
    effect === 'abandon'
      ? 'abandoned'
      : effect === 'queue' || effect === 'amend'
        ? 'validated'
        : effect === 'continue' || effect === 'say'
          ? 'in_progress'
          : 'on_staging';
  const claimed = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update specs set state = $2, failure = null, resume_at = null, resumes = 0,
         starts_at = null, held = null, not_before = null, due = null, accept_by = null, steps_left = '{}',
         ci_retries = case when $5::text is null then ci_retries else 0 end,
         ask = case when $7 and ask is not null then ask || E'\n\n' || $5::text else $5::text end,
         catching_up = case when $7 then catching_up else false end,
         request = case when $6::text is null then request else request || E'\n\n' || $6 end,
         updated_at = now(), version = version + 1
       where id = $1 and state = $3 and version = $4`,
      // A change is kept until the agent takes it: it is never refused because the agent is busy.
      [
        id,
        target,
        row.state,
        row.version,
        effect === 'continue' || effect === 'say' ? comment! : null,
        effect === 'amend' ? comment! : null,
        effect === 'say',
      ],
    );
    return updated.rowCount === 1;
  });
  if (!claimed) throw new AppError('decision_not_allowed', 409);
  await withAccount(deps.db, person.id, (c) =>
    c.query(
      `insert into decisions (spec_id, account_id, gate, answer, comment, actor, source)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, person.id, current.gate ?? 'queued', answer, comment ?? null, person.login, source],
    ),
  );
  if (effect === 'abandon') {
    await journal(deps.db, row, person.login, 'spec.abandoned', { source });
    await releaseBranch(deps, row, false);
    await onAbandoned(deps, row.project_id);
  } else if (effect === 'queue' || effect === 'amend') {
    await journal(deps.db, row, person.login, 'spec.validated', {
      source,
      ...(effect === 'amend' ? { amended: true } : {}),
    });
  } else if (effect === 'continue') {
    await journal(deps.db, row, person.login, 'spec.changes_requested', { source });
    const failed = (await deps.work.busy(row.project_id)) ? null : await runAsk(deps, id);
    if (failed) throw failed;
  } else if (effect === 'say') {
    // Its work's end calls the queue, which gives it the words first.
    await journal(deps.db, row, person.login, 'spec.changes_requested', { source, during: true });
  } else if (effect === 'merge') {
    await bringIn(deps, row, { actor: person.login, source }, current.lastWork !== null);
  }
  await pump(deps, row.project_id);
  return toSpec(deps, (await rowOf(deps.db, id))!);
}

/**
 * The spec, already claimed, reaches staging; or the agent first brings in what conflicts with it; or
 * it comes back to review with the reason the code host gave.
 */
async function bringIn(
  deps: SpecsDeps,
  row: SpecRow,
  by: { actor: string; source: Source | 'pono' },
  built: boolean,
): Promise<'merged' | 'catching_up' | 'refused'> {
  const { source } = by;
  const merged = row.pr_number
    ? await deps.work
        .merge(row.project_id, row.pr_number)
        .catch(() => ({ merged: false, reason: 'merge_failed' }) as const)
    : ({ merged: false, reason: 'no_pull_request' } as const);
  if (merged.merged) {
    if (source === 'pono')
      await withAccount(deps.db, row.account_id, (c) =>
        c.query(
          `insert into decisions (spec_id, account_id, gate, answer, actor, source)
           values ($1, $2, 'review', 'yes', $3, $4)`,
          [row.id, row.account_id, by.actor, source],
        ),
      );
    await journal(deps.db, row, by.actor, 'spec.on_staging', { source });
    // Before the next spec starts (pump): the staging database has few branches.
    await releaseBranch(deps, row, true);
    await onStaging(deps, row.project_id);
    await reviewSpec(deps, row);
    return 'merged';
  }
  if (merged.reason === 'conflict' && built) {
    // Another spec reached staging first: the agent brings it in, then it is read again, since the
    // code changed (038).
    await withSystem(deps.db, (c) =>
      c.query(
        `update specs set state = 'in_progress', ask = $2, catching_up = true, failure = null,
           updated_at = now(), version = version + 1 where id = $1`,
        [row.id, catchUpPrompt(row.title)],
      ),
    );
    await journal(deps.db, row, 'pono', 'spec.catching_up', { source });
    return 'catching_up';
  }
  // Back to review, with the reason the code host gave.
  await setState(deps.db, row.id, { state: 'to_review', failure: merged.reason });
  await journal(deps.db, row, by.actor, 'spec.merge_refused', { source, code: merged.reason });
  return 'refused';
}

/**
 * What the person wants, or Pono drew from it: these may reach the test release without asking
 * (spec 057). What comes from outside, from a member or from what broke online never does; a loop
 * and a goal keep what their own sentence says.
 */
const OWN_WISHES: readonly SpecRow['proposed_by'][] = ['person', 'review', 'routine', 'check'];

/** Whether everything the project asks to check ran and found nothing: any doubt is a no. */
async function allGood(deps: SpecsDeps, row: SpecRow): Promise<boolean> {
  if (row.state !== 'to_review' || !row.pr_number || row.failure || row.ci_red || row.ask)
    return false;
  const levels = (await deps.steps?.levels(row.project_id)) ?? {};
  const works = await deps.work.works(row.id);
  if (levels[LOOK] !== 'off') {
    const verdict = await verdictOf(deps.db, row.id, works);
    if (
      verdict?.state !== 'done' ||
      verdict.items.length < row.criteria.length ||
      verdict.items.some((item) => item.verdict !== 'pass')
    )
      return false;
  }
  const ran = await stepsOf(deps.db, row.id, works);
  return (deps.steps?.sessions ?? [])
    .filter(({ id }) => levels[id] !== 'off')
    .every(({ id }) => {
      const run = ran.find((r) => r.id === id);
      return (
        run?.state === 'done' && run.audited && run.findings.every((f) => f.severity !== 'high')
      );
    });
}

const HOUR = 3_600_000;

/**
 * « Met en test sans demander » (spec 057): a delivered spec whose checks are all good reaches
 * staging by itself. False when the person decides. While the code host still checks, Pono waits for
 * its word, and reads once more at the next full hour (`last`).
 */
async function acceptAlone(deps: SpecsDeps, id: string, last = false): Promise<boolean> {
  const row = await rowOf(deps.db, id);
  // Decided meanwhile, or sent back to the agent: nothing to ask.
  if (row?.state !== 'to_review') return true;
  const forget = () =>
    withSystem(deps.db, (c) => c.query('update specs set accept_by = null where id = $1', [id]));
  if (
    !OWN_WISHES.includes(row.proposed_by) ||
    (await rulesOf(deps, row.project_id)).level !== 'test' ||
    !(await allGood(deps, row))
  ) {
    if (row.accept_by) await forget();
    return false;
  }
  const checks = await deps.work.checks(row.project_id, row.pr_number!).catch(() => null);
  if (checks?.state === 'pending' && !last) {
    const at = row.accept_by ?? new Date((Math.floor(Date.now() / HOUR) + 1) * HOUR);
    await withSystem(deps.db, (c) =>
      c.query("update specs set accept_by = $2 where id = $1 and state = 'to_review'", [id, at]),
    );
    deps.wakeAt?.(at);
    return true;
  }
  if (checks?.state !== 'success') {
    if (row.accept_by) await forget();
    return false;
  }
  const claimed = await withSystem(deps.db, (c) =>
    c.query(
      `update specs set state = 'on_staging', accept_by = null, updated_at = now(), version = version + 1
       where id = $1 and state = 'to_review' and version = $2`,
      [id, row.version],
    ),
  );
  // The person answered at the same moment: their word stands.
  if (!claimed.rowCount) return true;
  return (await bringIn(deps, row, { actor: 'pono', source: 'pono' }, true)) !== 'refused';
}

/** The code host's checks of a spec's branch ended green: what only waited for them goes on (057). */
export async function checksPassed(
  deps: SpecsDeps,
  event: { fullName: string; branch: string },
): Promise<void> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; account_id: string; project_id: string }>(
      `select s.id, s.account_id, s.project_id from specs s
       join project_resources r on r.project_id = s.project_id and r.step = 'repository'
       where r.external_id = $1 and s.branch = $2 and s.accept_by is not null`,
      [event.fullName, event.branch],
    );
    return found.rows[0];
  });
  if (row) await acceptOrAsk(deps, row);
}

async function acceptOrAsk(
  deps: SpecsDeps,
  row: { id: string; account_id: string; project_id: string },
  last = false,
): Promise<void> {
  if (!(await acceptAlone(deps, row.id, last))) await waiting(deps, row);
  await pump(deps, row.project_id);
}

/**
 * Words for the agent of a spec it is building or has delivered (049): kept until it is free, then
 * it goes on, on the same branch. False when the spec is over, or was never started.
 */
async function tellAgent(
  deps: SpecsDeps,
  id: string,
  text: string,
  journalled: { actor: string; kind: string },
): Promise<boolean> {
  // The person may decide at the same moment: read again, then written on what was read.
  for (let tries = 0; tries < 3; tries += 1) {
    const row = await rowOf(deps.db, id);
    if (!row || !['in_progress', 'to_review'].includes(row.state)) return false;
    const kept = await withSystem(deps.db, (c) =>
      c.query(
        `update specs set catching_up = case when state = 'in_progress' then catching_up else false end,
           state = 'in_progress', failure = null, resume_at = null, resumes = 0, due = null,
           steps_left = '{}', ci_retries = 0,
           ask = case when ask is null then $3 else ask || E'\n\n' || $3 end,
           updated_at = now(), version = version + 1 where id = $1 and version = $2`,
        [id, row.version, text],
      ),
    );
    if (!kept.rowCount) continue;
    await journal(deps.db, row, journalled.actor, journalled.kind);
    await pump(deps, row.project_id);
    return true;
  }
  return false;
}

/** Someone who may write in the repository asks for changes on a spec's pull request (049). */
export async function remarkReceived(
  deps: SpecsDeps,
  event: { fullName: string; prNumber: number; text: string; by: string },
): Promise<{ specId: string } | null> {
  const id = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string }>(
      `select s.id from specs s
       join project_resources r on r.project_id = s.project_id and r.step = 'repository'
       where r.external_id = $1 and s.pr_number = $2`,
      [event.fullName, event.prNumber],
    );
    return found.rows[0]?.id;
  });
  const told =
    id && (await tellAgent(deps, id, event.text, { actor: event.by, kind: 'spec.remarked' }));
  return told ? { specId: id } : null;
}

/** What the agent reads when the person answered what it had asked at a connected server (049). */
export const ANSWERED_PROMPT =
  'The person answered your requests at the connected servers. Call connected_tools to read what they said and what the servers returned, then finish what waited for it. If nothing is left to do, change nothing and say so.';

/**
 * The person answered everything the agent had asked (049): it goes on with it. Nothing when it works
 * now, when words already wait for it, or when it starts again by itself after its limit.
 */
export async function requestsAnswered(deps: SpecsDeps, specId: string): Promise<boolean> {
  const row = await rowOf(deps.db, specId);
  if (!row || row.ask !== null || row.resume_at || (await deps.work.busy(row.project_id)))
    return false;
  return tellAgent(deps, specId, ANSWERED_PROMPT, { actor: 'pono', kind: 'spec.answered' });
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
         not_before = null, updated_at = now(), version = version + 1 where id = $1`,
      [id, row.project_id],
    ),
  );
  await journal(deps.db, row, person.login, 'spec.moved_first');
  // It waited for a date, not for another spec: it starts now.
  await pump(deps, row.project_id);
  return toSpec(deps, (await rowOf(deps.db, id))!);
}

/**
 * The person chooses when a spec not started yet may start (spec 053), or takes the date back. One that
 * Pono planned by itself becomes theirs: choosing its date is a « yes ».
 */
export async function startOn(
  deps: SpecsDeps,
  person: Person,
  id: string,
  input: unknown,
  source: Source,
  now = new Date(),
): Promise<Spec> {
  const parsed = StartOn.safeParse(input);
  const at = parsed.data?.at ? startHour(new Date(parsed.data.at), now) : null;
  if (!parsed.success || (parsed.data.at && !at)) throw new AppError('invalid_date', 400);
  const row = await ownRow(deps, person, id);
  const planned = row.state === 'proposed' && row.starts_at !== null;
  if (row.state !== 'validated' && !planned) throw new AppError('decision_not_allowed', 409);
  const updated = await withSystem(deps.db, (c) =>
    c.query(
      `update specs set state = 'validated', not_before = $2, starts_at = null, held = null,
         updated_at = now(), version = version + 1
       where id = $1 and state = $3 and version = $4`,
      [id, at, row.state, row.version],
    ),
  );
  if (!updated.rowCount) throw new AppError('decision_not_allowed', 409);
  // Theirs from now on: neither a window nor a budget holds it back.
  if (planned || (row.autonomy && !row.decided))
    await withAccount(deps.db, person.id, (c) =>
      c.query(
        `insert into decisions (spec_id, account_id, gate, answer, actor, source)
         values ($1, $2, 'validate', 'yes', $3, $4)`,
        [id, person.id, person.login, source],
      ),
    );
  await journal(deps.db, row, person.login, 'spec.start_chosen', {
    source,
    at: at?.toISOString() ?? null,
  });
  if (at) deps.wakeAt?.(at);
  await pump(deps, row.project_id);
  return toSpec(deps, (await rowOf(deps.db, id))!);
}

/** The person says a waiting spec needs nothing from those still open, or takes it back (038). */
export async function setIndependent(
  deps: SpecsDeps,
  person: Person,
  id: string,
  independent: boolean,
): Promise<Spec> {
  const row = await ownRow(deps, person, id);
  const updated = await withSystem(deps.db, (c) =>
    c.query(
      `update specs set independent = $2, updated_at = now(), version = version + 1
       where id = $1 and state in ('proposed', 'validated')`,
      [id, independent],
    ),
  );
  if (!updated.rowCount) throw new AppError('decision_not_allowed', 409);
  await journal(deps.db, row, person.login, 'spec.independent', { independent });
  await pump(deps, row.project_id);
  return toSpec(deps, (await rowOf(deps.db, id))!);
}

const codeOf = (error: unknown) => (error as { code?: string }).code ?? 'start_failed';

/**
 * Gives the agent what was asked on a spec. Kept when another work began meanwhile (its end calls
 * the queue back); returns the error when it could not start, the spec being back to the person.
 */
async function runAsk(deps: SpecsDeps, id: string): Promise<Error | null> {
  const row = await rowOf(deps.db, id);
  const ask = row?.ask;
  if (!row || !ask || row.state !== 'in_progress') return null;
  const claimed = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update specs set ask = null, updated_at = now(), version = version + 1
       where id = $1 and state = 'in_progress' and version = $2 and ask is not null`,
      [id, row.version],
    );
    return updated.rowCount === 1;
  });
  if (!claimed) return null;
  try {
    const works = await deps.work.works(id);
    const last = works[0];
    if (!last) throw new AppError('start_failed', 409);
    const broken = (await verdictOf(deps.db, id, works))?.broken ?? [];
    // An agent still at its limit is not started again for nothing: a free one takes over (037).
    const agent =
      last.state === 'waiting_quota'
        ? freeAgent(
            allowedAgents(
              await deps.work.limits(row.account_id),
              await rulesOf(deps, row.project_id),
              last.agent,
            ),
            last.agent,
          )
        : await linkedAgent(deps, { ...row, agent: last.agent });
    const login = (await loginOf(deps.db, row.account_id)) ?? 'pono';
    await deps.work.continue(
      { id: row.account_id, login },
      last.id,
      ask,
      { ...briefOf(row), ...(broken.length ? { broken } : {}) },
      agent ?? undefined,
    );
    if (agent && agent !== row.agent) await setAgent(deps.db, id, agent);
    return null;
  } catch (error) {
    if (codeOf(error) === 'work_busy') {
      await withSystem(deps.db, (c) =>
        c.query("update specs set ask = $2 where id = $1 and state = 'in_progress'", [id, ask]),
      );
      return null;
    }
    // Back where the person can say it again: to review, or stopped when it has no pull request.
    await withSystem(deps.db, (c) =>
      c.query('update specs set catching_up = false where id = $1', [id]),
    );
    await setState(deps.db, id, {
      state: row.pr_number ? 'to_review' : 'in_progress',
      failure: codeOf(error),
    });
    return error as Error;
  }
}

/** Marks a separate session to run once the agent is free. */
async function setDue(db: Database, id: string, due: 'verify' | 'review') {
  await withSystem(db, (c) => c.query('update specs set due = $2 where id = $1', [id, due]));
}

/** Takes a waiting session; false when another call of the queue took it first. */
async function takeDue(db: Database, id: string, due: 'verify' | 'review'): Promise<boolean> {
  const taken = await withSystem(db, (c) =>
    c.query('update specs set due = null where id = $1 and due = $2', [id, due]),
  );
  return taken.rowCount === 1;
}

/**
 * What waited for the agent, before any new spec (038): the person's requests, then a red CI, then
 * the verifier and the review. True when one of them started.
 */
async function pumpWaiting(deps: SpecsDeps, projectId: string): Promise<boolean> {
  const rows = await withSystem(deps.db, async (c) => {
    const found = await c.query<SpecRow>(
      `select ${COLUMNS} from specs s join projects p on p.id = s.project_id
       where s.project_id = $1 and ((s.state = 'in_progress' and s.ask is not null)
         or (s.state = 'to_review'
           and (s.ci_red is not null or s.due = 'verify' or s.steps_left <> '{}'))
         or (s.state = 'on_staging' and s.due = 'review'))
       order by case when s.ask is not null then 0 when s.state = 'to_review' and s.ci_red is not null
         then 1 when s.due = 'verify' then 2 else 3 end, s.updated_at`,
      [projectId],
    );
    return found.rows;
  });
  for (const row of rows) {
    if (row.ask !== null) {
      const failed = await runAsk(deps, row.id);
      if (failed) {
        deps.onFailure?.('spec_change_failed', failed);
        await waiting(deps, row);
      }
    } else if (row.state === 'to_review' && (row.due === 'verify' || row.steps_left.length)) {
      await takeDue(deps.db, row.id, 'verify');
      await nextCheck(deps, row.id);
    } else if (row.state === 'to_review' && row.ci_red) {
      await ciRed(deps, row, row.ci_red);
    } else if (await takeDue(deps.db, row.id, 'review')) await reviewSpec(deps, row);
    if (await deps.work.busy(projectId)) return true;
  }
  return false;
}

/**
 * The queue: one agent at a time in a project. What waited for the agent goes first; then the first
 * validated spec starts, from a staging that holds the previous one. A spec still to review holds
 * the others back, except those that need nothing from it (038). Called on events only (a launch, a
 * decision, the end of a work), never on a timer.
 */
export async function pump(deps: SpecsDeps, projectId: string): Promise<void> {
  if (await deps.work.busy(projectId)) return;
  if (await pumpWaiting(deps, projectId)) return;
  const dates = (await rulesOf(deps, projectId)).listens?.plan !== false;
  const next = await withSystem(deps.db, async (c) => {
    const found = await c.query<SpecRow & { login: string }>(
      `with open as (
         select count(*) filter (where state = 'in_progress') as building,
           count(*) filter (where state = 'to_review') as reading
         from specs where project_id = $1)
       select ${COLUMNS}, a.login from specs s join projects p on p.id = s.project_id
       join accounts a on a.id = s.account_id cross join open
       where s.project_id = $1 and s.state = 'validated' and open.building = 0
         and (s.not_before is null or ($3 and s.not_before <= now()))
         and (open.reading = 0 or (s.independent and (open.reading < $2 or not s.autonomy
           or exists (select 1 from decisions d where d.spec_id = s.id))))
       order by s.position limit 1`,
      [projectId, MAX_OPEN, dates],
    );
    return found.rows[0];
  });
  if (!next) return;
  // Launched by Pono, then kept waiting behind another spec past its window: it goes back to wait
  // for the next one (spec 035). What the person launched starts at once, whatever the hour.
  if (next.autonomy && !next.decided) {
    const now = new Date();
    const rules = await rulesOf(deps, projectId, now);
    if (!builds(levelFor(rules, next)) || rules.spent || !rules.startsAt || rules.startsAt > now) {
      await withSystem(deps.db, (c) =>
        c.query(
          `update specs set state = 'proposed', autonomy = false, updated_at = now(), version = version + 1
           where id = $1 and state = 'validated'`,
          [next.id],
        ),
      );
      if (!(await autoStart(deps, next.id))) await waiting(deps, next);
      return pump(deps, projectId);
    }
  }
  const claimed = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update specs set state = 'in_progress', failure = null, updated_at = now(), version = version + 1
       where id = $1 and state = 'validated' and not exists (
         select 1 from specs o where o.project_id = $2 and o.state = 'in_progress')`,
      [next.id, projectId],
    );
    return updated.rowCount === 1;
  });
  if (!claimed) return;
  try {
    await deps.work.start(
      { id: next.account_id, login: next.login },
      next.slug,
      { prompt: next.request, agent: await linkedAgent(deps, next) },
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
    const busy = codeOf(error) === 'work_busy';
    if (!busy) deps.onFailure?.('spec_start_failed', error);
    await setState(deps.db, next.id, {
      state: 'validated',
      failure: busy ? null : codeOf(error),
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
      `select distinct project_id from specs where state = 'validated'
         or (state = 'in_progress' and ask is not null)
         or (state = 'to_review' and (ci_red is not null or steps_left <> '{}')) or due is not null`,
    );
    return found.rows.map((r) => r.project_id);
  });
  for (const projectId of projects) await pump(deps, projectId);
  return projects.length;
}

/**
 * The agent of a spec stopped at its usage limit (spec 037): another agent that can work now takes
 * over at once; else the spec waits for the full hour after the first limit lifts. Without a known
 * date, or after MAX_RESUMES relaunches, the person decides.
 */
async function afterLimit(deps: SpecsDeps, specId: string, ended: SpecWork): Promise<void> {
  const row = await rowOf(deps.db, specId);
  if (!row || row.state !== 'in_progress') return;
  const now = new Date();
  // The agent that just stopped is at its limit, even when it did not say until when.
  const rules = await rulesOf(deps, row.project_id, now);
  const others = allowedAgents(await deps.work.limits(row.account_id), rules, ended.agent).filter(
    (l) => l.agent !== ended.agent,
  );
  if (row.resumes >= MAX_RESUMES) {
    await journal(deps.db, row, 'pono', 'spec.resume_stopped', { resumes: row.resumes });
    return waiting(deps, row);
  }
  const free = freeAgent(others, row.agent);
  if (free) {
    const at = await mayGoOn(deps, row, now);
    if (!at) return waiting(deps, row);
    return at > now ? planResume(deps, row, at) : relaunch(deps, row, ended, free);
  }
  const dates = [ended.resetsAt ?? null, ...others.map((l) => l.until)].filter(
    (d): d is Date => d !== null,
  );
  if (!dates.length) return waiting(deps, row);
  const at = await mayGoOn(deps, row, resumeHour(new Date(Math.min(...dates.map(Number))), now));
  if (!at) return waiting(deps, row);
  await planResume(deps, row, at);
}

type Rules = Awaited<ReturnType<SpecsAutonomy['rules']>>;

async function rulesOf(deps: SpecsDeps, projectId: string, at = new Date()): Promise<Rules> {
  return (
    (await deps.autonomy?.rules(projectId, at)) ?? {
      level: 'propose',
      fallback: true,
      startsAt: null,
      spent: false,
    }
  );
}

/** The connected agents, the one the person puts first on this project ahead (spec 056). */
export async function agentsFor(
  deps: SpecsDeps,
  accountId: string,
  projectId: string,
): Promise<AgentLimit['agent'][]> {
  const agents = await deps.work.agents(accountId);
  const { first } = await rulesOf(deps, projectId);
  return first && agents.includes(first) ? [first, ...agents.filter((a) => a !== first)] : agents;
}

/** Without the person's word for a backup agent, only the spec's own agent goes on (spec 035). */
const allowedAgents = (
  limits: readonly AgentLimit[],
  rules: Rules,
  agent: AgentLimit['agent'],
): AgentLimit[] =>
  // The included agent's trial never takes over from the person's own agent (spec 064).
  // Leaving the trial for the person's own agent needs no word for a backup: it is theirs (076).
  limits.filter(
    (l) => l.agent === agent || ((rules.fallback || isIncluded(agent)) && !isIncluded(l.agent)),
  );

/**
 * When a stopped spec may go on, from `at`: at once for one the person launched or decided on; in a
 * window and within the budget for one Pono launched by itself; null when it must ask her.
 */
async function mayGoOn(deps: SpecsDeps, row: SpecRow, at: Date): Promise<Date | null> {
  if (!row.autonomy || row.decided) return at;
  const rules = await rulesOf(deps, row.project_id, at);
  return builds(levelFor(rules, row)) && !rules.spent ? rules.startsAt : null;
}

/** The levels at which Pono starts a spec by itself; `test` goes further, at the end (057). */
const builds = (level: Rules['level'] | null) => level === 'build' || level === 'test';

/** What breaks online has a level of its own (spec 028). */
const levelFor = (
  rules: Pick<Rules, 'level' | 'production'>,
  row: Pick<SpecRow, 'proposed_by' | 'loop_level'>,
) =>
  HAS_LEVEL.includes(row.proposed_by)
    ? row.loop_level
    : row.proposed_by === 'production'
      ? (rules.production ?? 'propose')
      : rules.level;

/**
 * A spec the review or a routine proposed, with the level « build » (spec 035): started now inside a window,
 * planned for the next one, or held with the reason. True when the person has nothing to do. It
 * stops at « to review » like any other, unless the project lets good ones go on (057).
 */
async function autoStart(deps: SpecsDeps, specId: string, now = new Date()): Promise<boolean> {
  const row = await rowOf(deps.db, specId);
  if (!row || row.state !== 'proposed' || row.decided) return false;
  // Only the owner's « yes » starts what they or a member proposed (039).
  if (row.proposed_by === 'person' || row.proposed_by === 'member') return false;
  const rules = await rulesOf(deps, row.project_id, now);
  const build = builds(levelFor(rules, row));
  const held = !build ? null : rules.spent ? 'budget' : rules.startsAt ? null : 'no_window';
  const at = build && !held ? rules.startsAt : null;
  const launch = at !== null && at <= now;
  const claimed = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update specs set state = $3, autonomy = $4, starts_at = $5, held = $6,
         updated_at = now(), version = version + 1
       where id = $1 and state = 'proposed' and version = $2`,
      [specId, row.version, launch ? 'validated' : 'proposed', launch, launch ? null : at, held],
    );
    return updated.rowCount === 1;
  });
  // Someone decided meanwhile: nothing more to say to the person.
  if (!claimed) return true;
  if (!at) {
    if (held) await journal(deps.db, row, 'pono', 'spec.autostart_held', { reason: held });
    return false;
  }
  if (launch) {
    await journal(deps.db, row, 'pono', 'spec.autostarted');
    await pump(deps, row.project_id);
  } else {
    await journal(deps.db, row, 'pono', 'spec.autostart_planned', { at: at.toISOString() });
    deps.wakeAt?.(at);
  }
  return true;
}

/** The person changed the settings: what Pono or a routine proposed is seen again with the new ones. */
export async function replanSpecs(deps: SpecsDeps, projectId: string): Promise<void> {
  const planned = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string }>(
      `select id from specs where project_id = $1 and state = 'proposed'
         and proposed_by not in ('person', 'member')
       order by position`,
      [projectId],
    );
    return found.rows.map((r) => r.id);
  });
  for (const id of planned) await autoStart(deps, id);
  // About to reach the test release alone: only if the person still wants it (057).
  for (const row of await accepting(deps, 'project_id = $1', projectId))
    await acceptOrAsk(deps, row);
  // The dates that came while they were cut (056).
  await pump(deps, projectId);
}

/** The specs Pono is about to put in test by itself. */
const accepting = (deps: SpecsDeps, where: string, value: string | Date) =>
  withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; account_id: string; project_id: string }>(
      `select id, account_id, project_id from specs
       where state = 'to_review' and accept_by is not null and ${where}`,
      [value],
    );
    return found.rows;
  });

/** The dates the person chose that have come (spec 053): those specs wait their turn like the others. */
async function wakeDated(deps: SpecsDeps, now: Date): Promise<Date | null> {
  const due = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ project_id: string }>(
      `select distinct project_id from specs where state = 'validated' and not_before <= $1`,
      [now],
    );
    return found.rows.map((r) => r.project_id);
  });
  for (const projectId of due) {
    // Cut by the person: the date starts nothing, the spec stays planned (056).
    if ((await rulesOf(deps, projectId, now)).listens?.plan === false) continue;
    await withSystem(deps.db, (c) =>
      c.query(
        `update specs set not_before = null, updated_at = now(), version = version + 1
         where state = 'validated' and project_id = $1 and not_before <= $2`,
        [projectId, now],
      ),
    );
    await pump(deps, projectId).catch((error: unknown) =>
      deps.onFailure?.('spec_date_failed', error),
    );
  }
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ at: Date | null }>(
      "select min(not_before) as at from specs where state = 'validated' and not_before > $1",
      [now],
    );
    return found.rows[0]?.at ?? null;
  });
}

/**
 * What the one alarm does (specs 035 and 037): starts the specs whose window opens, starts again
 * those whose limit lifted, and returns the next moment to wake at, if any.
 */
export async function wakeSpecs(deps: SpecsDeps, now = new Date()): Promise<Date | null> {
  const due = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; account_id: string }>(
      `select id, account_id from specs where state = 'proposed' and starts_at <= $1
       order by starts_at, position`,
      [now],
    );
    return found.rows;
  });
  for (const row of due) {
    try {
      if (!(await autoStart(deps, row.id, now))) await waiting(deps, row);
    } catch (error) {
      deps.onFailure?.('spec_autostart_failed', error);
    }
  }
  for (const row of await accepting(deps, 'accept_by <= $1', now))
    await acceptOrAsk(deps, row, true).catch((error: unknown) =>
      deps.onFailure?.('spec_accept_failed', error),
    );
  const resumes = await resumeLimited(deps, now);
  const starts = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ at: Date | null }>(
      `select least(min(starts_at) filter (where state = 'proposed' and starts_at > $1),
         min(accept_by) filter (where state = 'to_review' and accept_by > $1)) as at from specs`,
      [now],
    );
    return found.rows[0]?.at ?? null;
  });
  const dates = await wakeDated(deps, now);
  const next = [resumes, starts, dates].flatMap((at) => (at ? [+at] : []));
  return next.length ? new Date(Math.min(...next)) : null;
}

/** The spec is tried again at that hour, unless the person decides before. */
async function planResume(deps: SpecsDeps, row: SpecRow, at: Date): Promise<void> {
  const planned = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update specs set resume_at = $2, updated_at = now(), version = version + 1
       where id = $1 and state = 'in_progress' and version = $3`,
      [row.id, at, row.version],
    );
    return updated.rowCount === 1;
  });
  if (!planned) return;
  await journal(deps.db, row, 'pono', 'spec.resume_planned', { at: at.toISOString() });
  deps.wakeAt?.(at);
}

/** Starts a limited spec again with an agent that can work; only one caller passes. */
async function relaunch(
  deps: SpecsDeps,
  row: SpecRow,
  last: SpecWork,
  agent: CodingAgent,
): Promise<void> {
  const claimed = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update specs set resume_at = null, resumes = resumes + 1, agent = $3, failure = null,
         updated_at = now(), version = version + 1
       where id = $1 and state = 'in_progress' and version = $2`,
      [row.id, row.version, agent],
    );
    return updated.rowCount === 1;
  });
  if (!claimed) return;
  const login = (await loginOf(deps.db, row.account_id)) ?? 'pono';
  const prompts = (await deps.work.works(row.id)).map((w) => w.prompt);
  try {
    await deps.work.continue(
      { id: row.account_id, login },
      last.id,
      resumePrompt(row.title, interruptedAsk(prompts, row)),
      briefOf(row),
      agent,
    );
    await journal(deps.db, row, 'pono', 'spec.resumed', { agent, from: last.agent });
  } catch (error) {
    // Not started (another work runs, the sandbox failed): tried again on the next hour, counted.
    deps.onFailure?.('spec_resume_failed', error);
    await setState(deps.db, row.id, {
      failure: codeOf(error),
    });
    const after = await rowOf(deps.db, row.id);
    if (!after || after.state !== 'in_progress') return;
    if (after.resumes >= MAX_RESUMES) return waiting(deps, after);
    const now = new Date();
    await planResume(deps, after, resumeHour(now, now));
  }
}

/**
 * Starts again the specs whose hour has come, and returns the next hour to wake at, if any. Called
 * by the alarm it asked for, and once at start (spec 037); never on a repeated timer.
 */
export async function resumeLimited(deps: SpecsDeps, now = new Date()): Promise<Date | null> {
  const due = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string }>(
      "select id from specs where state = 'in_progress' and resume_at <= $1 order by resume_at",
      [now],
    );
    return found.rows.map((r) => r.id);
  });
  for (const id of due) {
    try {
      const row = await rowOf(deps.db, id);
      const last = (await deps.work.works(id))[0];
      if (!row || !last || row.state !== 'in_progress' || !row.resume_at) continue;
      const limits = allowedAgents(
        await deps.work.limits(row.account_id),
        await rulesOf(deps, row.project_id, now),
        row.agent,
      );
      const agent = freeAgent(limits, row.agent);
      const at = await mayGoOn(deps, row, now);
      if (at && at > now) {
        await planResume(deps, row, at);
        continue;
      }
      if (agent && at) {
        await relaunch(deps, row, last, agent);
        continue;
      }
      // Still limited (another work used the subscription since), or no agent connected any more.
      const dates = limits.flatMap((l) => (l.until ? [+l.until] : []));
      if (at && dates.length)
        await planResume(deps, row, resumeHour(new Date(Math.min(...dates)), now));
      else {
        await withSystem(deps.db, (c) =>
          c.query('update specs set resume_at = null, updated_at = now() where id = $1', [id]),
        );
        await waiting(deps, row);
      }
    } catch (error) {
      deps.onFailure?.('spec_resume_failed', error);
    }
  }
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ at: Date | null }>(
      "select min(resume_at) as at from specs where state = 'in_progress' and resume_at > $1",
      [now],
    );
    return found.rows[0]?.at ?? null;
  });
}

/** A work that stopped before its end: what it pushed is kept, and is not a finished spec (064). */
const CUT = ['trial_spent', 'agent_silent', 'agent_exited'];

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
  const cut = ended?.failure && CUT.includes(ended.failure) ? ended.failure : null;
  // The free trial ended before the work did: the person's own agent goes on, if one is linked (076).
  const trialOver =
    cut === 'trial_spent' &&
    row.ask === null &&
    (await deps.work.agents(row.account_id)).some((agent) => !isIncluded(agent));
  if (row.state === 'in_progress' && (ended?.state === 'waiting_quota' || (ended && trialOver))) {
    // Cut by the usage limit: what it had done is kept, never shown as finished (spec 037).
    if (delivery?.state === 'pushed' && delivery.prNumber) {
      await setState(deps.db, row.id, {
        prNumber: delivery.prNumber,
        ...(delivery.prUrl ? { prUrl: delivery.prUrl } : {}),
      });
    }
    await afterLimit(deps, row.id, ended);
  } else if (row.state === 'in_progress' && row.ask !== null) {
    // The person wrote while it worked (053): its next turn is theirs, before anyone reads it again.
    if (delivery?.state === 'pushed' && delivery.prNumber)
      await setState(deps.db, row.id, {
        prNumber: delivery.prNumber,
        ...(delivery.prUrl ? { prUrl: delivery.prUrl } : {}),
      });
  } else if (row.state === 'in_progress' && delivery?.state === 'pushed' && delivery.prNumber) {
    await withSystem(deps.db, (c) =>
      c.query('update specs set resumes = 0, resume_at = null, catching_up = false where id = $1', [
        row.id,
      ]),
    );
    await setState(deps.db, row.id, {
      state: 'to_review',
      failure: cut,
      prNumber: delivery.prNumber,
      ...(delivery.prUrl ? { prUrl: delivery.prUrl } : {}),
    });
    await journal(deps.db, row, 'pono', 'spec.to_review', {
      pr: delivery.prNumber,
      ...(cut ? { cut } : {}),
    });
    // Asked without criteria (the console's box): the ones the agent wrote are judged (spec 062).
    if (!row.criteria.length && delivery.criteria?.length)
      await withSystem(deps.db, (c) =>
        c.query("update specs set criteria = $2 where id = $1 and criteria = '[]'::jsonb", [
          row.id,
          JSON.stringify(delivery.criteria),
        ]),
      );
    // The e-mail waits for the end of the checks, to say what they found (specs 027, 050).
    // Unfinished, it is not checked nor kept by itself: the person says what comes next.
    if (cut) await waiting(deps, row);
    else await startChecks(deps, row);
  } else if (
    row.state === 'in_progress' &&
    ended?.state === 'done' &&
    delivery?.state === 'nothing' &&
    row.pr_number
  ) {
    // A follow-up that changed nothing (a check, a question): its pull request is still there to
    // review, so the person keeps « yes » (013b, E8: a verification left the spec stuck).
    await withSystem(deps.db, (c) =>
      c.query('update specs set catching_up = false where id = $1', [row.id]),
    );
    await setState(deps.db, row.id, { state: 'to_review' });
    await journal(deps.db, row, 'pono', 'spec.to_review', { pr: row.pr_number, unchanged: true });
    // Sent back by the checks, it had nothing to change: the person is told now.
    if (row.ci_retries) await waiting(deps, row);
  }
  // The agent stopped without delivering (a failure, nothing to push): the spec waits for the
  // person's « change » or « abandon » (spec 027). A usage limit is one only when Pono cannot start
  // the work again by itself (specs 027b and 037): afterLimit says it then.
  const after = await rowOf(deps.db, row.id);
  if (
    after?.state === 'in_progress' &&
    after.ask === null &&
    ended &&
    !trialOver &&
    !['starting', 'running', 'waiting_quota'].includes(ended.state)
  ) {
    await waiting(deps, after);
  }
  await pump(deps, row.project_id);
}

type Started = 'running' | 'busy' | 'cannot';

/** The separate verifier on a delivered spec (spec 018); it never blocks the person. */
async function verifySpec(deps: SpecsDeps, row: SpecRow, login: string): Promise<Started> {
  if (!deps.work.verify || !row.criteria.length) return 'cannot';
  const pr = row.pr_number;
  const started = await deps.work
    .verify(
      { id: row.account_id, login },
      {
        slug: row.slug,
        specId: row.id,
        criteria: row.criteria,
        asked: row.request,
        fallback: (await rulesOf(deps, row.project_id)).fallback,
        ...(pr ? { checks: () => deps.work.checks(row.project_id, pr) } : {}),
      },
    )
    .catch(() => null);
  if (!started) return (await deps.work.busy(row.project_id)) ? 'busy' : 'cannot';
  await withSystem(deps.db, (c) =>
    c.query('insert into verdicts (spec_id, account_id, work_id) values ($1, $2, $3)', [
      row.id,
      row.account_id,
      started.workId,
    ]),
  );
  followers.moved(row.id);
  return 'running';
}

/** One check in a session of its own (spec 050). What could not run is said, never taken as passed. */
async function runStep(
  deps: SpecsDeps,
  row: SpecRow,
  login: string,
  step: SpecsSteps['sessions'][number],
): Promise<Started> {
  const { steps, work } = deps;
  if (!steps || !work.step || !row.pr_number) return 'cannot';
  const words = await wordsOf(deps.db, row.id);
  const started = await work
    .step(
      { id: row.account_id, login },
      {
        slug: row.slug,
        specId: row.id,
        step: step.id,
        prNumber: row.pr_number,
        dependencies: step.dependencies,
        project: step.project,
        fallback: (await rulesOf(deps, row.project_id)).fallback,
        prompt: (reads) => steps.prompt(step.id, { ...briefOf(row), words }, reads),
      },
    )
    .catch((error: unknown) => {
      deps.onFailure?.('step_failed', error);
      return null;
    });
  if (!started && (await work.busy(row.project_id))) return 'busy';
  const known = started && step.dependencies ? steps.known(started) : [];
  await withSystem(deps.db, (c) =>
    c.query(
      `insert into step_runs (spec_id, account_id, step, work_id, state, findings, audited)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        row.id,
        row.account_id,
        step.id,
        started?.workId ?? null,
        started ? 'running' : 'missed',
        JSON.stringify(known ?? []),
        known !== null,
      ],
    ),
  );
  return started ? 'running' : 'cannot';
}

const LOOK = 'look';

/**
 * The specs whose look is being prepared: its photographs take a minute. It is taken from the list
 * only once started, so that a server that restarts meanwhile does it again (spec 076).
 */
const looking = new Set<string>();

/** A spec was just delivered: every check that is not off, one after the other. */
async function startChecks(deps: SpecsDeps, row: SpecRow): Promise<void> {
  const levels = await deps.steps?.levels(row.project_id);
  const left = [LOOK, ...(deps.steps?.sessions ?? []).map((s) => s.id)].filter(
    (id) => levels?.[id] !== 'off',
  );
  await withSystem(deps.db, (c) =>
    c.query('update specs set steps_left = $2, accept_by = null where id = $1', [row.id, left]),
  );
  await nextCheck(deps, row.id);
}

/** Whether a check of the last delivery has not answered yet. */
async function checking(deps: SpecsDeps, id: string): Promise<boolean> {
  const works = await deps.work.works(id);
  if ((await verdictOf(deps.db, id, works))?.state === 'running') return true;
  return (await stepsOf(deps.db, id, works)).some((s) => s.state === 'running');
}

/** Runs the next check, or says what they found once none is left. Nothing once the person decided. */
async function nextCheck(deps: SpecsDeps, id: string): Promise<void> {
  for (;;) {
    const row = await rowOf(deps.db, id);
    if (!row) return;
    if (row.state !== 'to_review') {
      if (row.steps_left.length)
        await withSystem(deps.db, (c) =>
          c.query("update specs set steps_left = '{}' where id = $1", [id]),
        );
      return;
    }
    // One is still answering: its end calls back.
    if (await checking(deps, id)) return;
    const next = row.steps_left[0];
    if (!next) return settleChecks(deps, row);
    if (next === LOOK) {
      if (looking.has(id)) return;
      looking.add(id);
      try {
        const started = await verifySpec(
          deps,
          row,
          (await loginOf(deps.db, row.account_id)) ?? 'pono',
        );
        if (started === 'busy') return await setDue(deps.db, id, 'verify');
        await withSystem(deps.db, (c) =>
          c.query(
            'update specs set steps_left = steps_left[2:] where id = $1 and steps_left = $2',
            [id, row.steps_left],
          ),
        );
        if (started === 'running') return;
      } finally {
        looking.delete(id);
      }
      continue;
    }
    // Taken before it runs: two calls of the queue never run the same one.
    const taken = await withSystem(deps.db, (c) =>
      c.query('update specs set steps_left = steps_left[2:] where id = $1 and steps_left = $2', [
        id,
        row.steps_left,
      ]),
    );
    if (!taken.rowCount) return;
    const login = (await loginOf(deps.db, row.account_id)) ?? 'pono';
    const step = deps.steps?.sessions.find((s) => s.id === next);
    const started = step ? await runStep(deps, row, login, step) : 'cannot';
    if (started === 'running') return;
    if (started === 'busy') {
      // Another work began first: this check goes after it.
      await withSystem(deps.db, (c) =>
        c.query('update specs set steps_left = $2 where id = $1', [id, row.steps_left]),
      );
      return setDue(deps.db, id, 'verify');
    }
  }
}

/**
 * Every check answered (spec 050). What failed at a step that blocks goes back to the agent, all at
 * once, while it gets better and as many times as the method allows (spec 070); then, or when
 * nothing failed, the person decides.
 */
async function settleChecks(deps: SpecsDeps, row: SpecRow): Promise<void> {
  const levels = (await deps.steps?.levels(row.project_id)) ?? {};
  const works = await deps.work.works(row.id);
  const verdict = levels[LOOK] === 'block' ? await verdictOf(deps.db, row.id, works) : null;
  // A doubt goes back too (spec 070): the agent makes it visible, or corrects it.
  const criteria = (verdict?.state === 'done' ? verdict.items : [])
    .filter((item) => item.verdict !== 'pass')
    .map((item) => ({
      text: row.criteria[item.criterion - 1] ?? '',
      reason: item.reason,
      unclear: item.verdict === 'unclear',
    }));
  const ran = (await stepsOf(deps.db, row.id, works)).filter(
    (s) => s.state === 'done' && levels[s.id] === 'block',
  );
  const findings = ran.flatMap((s) => s.findings.filter((f) => f.severity === 'high'));
  const failed = [
    ...(criteria.length ? [LOOK] : []),
    ...ran.filter((s) => s.findings.some((f) => f.severity === 'high')).map((s) => s.id),
  ];
  const judged = verdict?.state === 'done' || ran.length > 0;
  if (deps.steps && judged) {
    const retries =
      row.ci_red?.retries ??
      (await deps.work.corrections?.(row.project_id, row.branch).catch(() => undefined)) ??
      CORRECTIONS;
    const next = await keepPass(deps.db, row, {
      n: row.ci_retries + 1,
      limit: retries,
      points: [
        ...criteria.map((c) => ({
          kind: c.unclear ? ('unclear' as const) : ('criterion' as const),
          text: c.text,
          why: c.reason,
        })),
        ...findings.map((f) => ({ kind: 'finding' as const, text: f.title, why: f.why })),
        ...(row.ci_red ? [redPoint(row.ci_red.failed)] : []),
      ],
    });
    if (next === 'correct' && failed.length) {
      const prompt = deps.steps.correction({
        checks: row.ci_red?.failed ?? null,
        criteria,
        broken: criteria.length ? (verdict?.broken ?? []) : [],
        findings,
        words: await wordsOf(deps.db, row.id),
      });
      return correct(deps, row, { prompt, retries, red: row.ci_red, steps: failed });
    }
    if (failed.length)
      await journal(deps.db, row, 'pono', 'spec.checks_failed', { steps: failed, ended: next });
    // Nothing more is tried, for any of what was found: the red checks alone do not start it again.
    if (row.ci_red && failed.length) {
      await stayRed(deps, row);
      return waiting(deps, row);
    }
  }
  if (row.ci_red) await ciRed(deps, row, row.ci_red);
  // Sent back by its red checks, the spec waits for nobody yet.
  if (!(await acceptAlone(deps, row.id))) await waiting(deps, row);
}

/** When the branch's method cannot be read. */
const CORRECTIONS = 5;

/** A check's session answered (spec 050): what it found is kept, then the next check runs. */
export async function stepAnswered(
  deps: SpecsDeps,
  answered: { workId: string; specId: string; step: string; text: string | null },
): Promise<void> {
  const { steps } = deps;
  const row = await rowOf(deps.db, answered.specId);
  if (!row || !steps) return;
  const said = answered.text === null ? null : steps.read(answered.text);
  const high = await withSystem(deps.db, async (c) => {
    const kept = await c.query<{ id: string; findings: StepFinding[] }>(
      "select id, findings from step_runs where work_id = $1 and spec_id = $2 and state = 'running'",
      [answered.workId, row.id],
    );
    const run = kept.rows[0];
    if (!run) return null;
    const findings = steps.together(run.findings, said ?? []);
    await c.query(
      'update step_runs set state = $2, findings = $3, updated_at = now() where id = $1',
      [run.id, said ? 'done' : 'unreadable', JSON.stringify(findings)],
    );
    return findings.filter((f) => f.severity === 'high').length;
  });
  if (high === null) return;
  await journal(deps.db, row, 'pono', 'spec.step_done', {
    step: answered.step,
    high,
    readable: said !== null,
  });
  await nextCheck(deps, row.id);
  await pump(deps, row.project_id);
}

/** The verifier answered (spec 018): its verdict is kept; the journal keeps only the counts. */
export async function verdictGiven(
  deps: SpecsDeps,
  verified: {
    workId: string;
    specId: string;
    items: SpecVerdict['items'] | null;
    broken?: readonly string[];
  },
): Promise<void> {
  const row = await rowOf(deps.db, verified.specId);
  if (!row) return;
  const updated = await withSystem(deps.db, (c) =>
    c.query(
      `update verdicts set state = $2, items = $3, broken = $5, updated_at = now() where work_id = $1 and spec_id = $4`,
      [
        verified.workId,
        verified.items ? 'done' : 'unreadable',
        JSON.stringify(verified.items ?? []),
        verified.specId,
        JSON.stringify(verified.broken ?? []),
      ],
    ),
  );
  if (!updated.rowCount) return;
  const count = (v: string) => (verified.items ?? []).filter((i) => i.verdict === v).length;
  await journal(deps.db, row, 'pono', 'spec.verified', {
    pass: count('pass'),
    fail: count('fail'),
    unclear: count('unclear'),
    readable: Boolean(verified.items),
  });
  // The next check, or the end of them: a red CI that came meanwhile is handled there.
  await nextCheck(deps, row.id);
  await pump(deps, row.project_id);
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
  if (deps.steps && !(await deps.steps.redGoesBack(row.project_id, event.failed))) return;
  await ciRed(deps, row, { failed: event.failed, retries: event.retries });
}

async function ciRed(
  deps: SpecsDeps,
  row: SpecRow,
  red: { failed: string[]; retries: number },
): Promise<void> {
  // The checks are running: the red CI waits for their end (no polling, their end calls back).
  if (
    row.steps_left.length ||
    (await deps.work.busy(row.project_id)) ||
    (await checking(deps, row.id))
  ) {
    await withSystem(deps.db, (c) =>
      c.query('update specs set ci_red = $2 where id = $1', [row.id, JSON.stringify(red)]),
    );
    return;
  }
  const next = await keepPass(deps.db, row, {
    n: row.ci_retries + 1,
    limit: red.retries,
    points: [redPoint(red.failed)],
  });
  if (next !== 'correct') return stayRed(deps, row);
  await correct(deps, row, { prompt: ciPrompt(red.failed), retries: red.retries, red, steps: [] });
}

const redPoint = (failed: readonly string[]) => ({
  kind: 'tests' as const,
  text: failed.join(', '),
  why: '',
});

/** The code host's checks are still red and nothing more is tried: the spec says it. */
async function stayRed(deps: SpecsDeps, row: SpecRow): Promise<void> {
  await withSystem(deps.db, (c) =>
    c.query(
      "update specs set ci_red = null, failure = 'ci_red', updated_at = now() where id = $1",
      [row.id],
    ),
  );
  await journal(deps.db, row, 'pono', 'spec.ci_red', { retries: row.ci_retries });
}

/** The agent goes on, on the same branch, with what the checks found. Counted: never without end. */
async function correct(
  deps: SpecsDeps,
  row: SpecRow,
  what: { prompt: string; retries: number; red: SpecRow['ci_red']; steps: string[] },
): Promise<void> {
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
    await deps.work.continue(
      { id: row.account_id, login },
      last.id,
      what.prompt,
      briefOf(row),
      await linkedAgent(deps, row),
    );
    await journal(deps.db, row, 'pono', 'spec.ci_retry', {
      retry: row.ci_retries + 1,
      of: what.retries,
      ...(what.steps.length ? { steps: what.steps } : {}),
    });
  } catch (error) {
    const busy = codeOf(error) === 'work_busy';
    await setState(deps.db, row.id, { state: 'to_review', failure: busy ? null : codeOf(error) });
    // Another work began first: this is seen again at its end, and this retry is not counted.
    if (busy)
      await withSystem(deps.db, (c) =>
        c.query(
          `update specs set ci_red = $2, ci_retries = ci_retries - 1,
             due = case when $3 then 'verify' else due end where id = $1`,
          [row.id, what.red ? JSON.stringify(what.red) : null, what.steps.length > 0],
        ),
      );
    // It could not go on: the person decides, with what the checks found.
    else if (what.steps.length) await waiting(deps, row);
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
  if (state === 'on_staging') {
    await onStaging(deps, row.project_id);
    await reviewSpec(deps, row);
  } else await onAbandoned(deps, row.project_id);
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
  source: Source | 'pono';
  at: Date;
}

export async function specOf(
  deps: SpecsDeps,
  person: Person,
  id: string,
  /** False: what Pono knows itself, at once; the code host takes a second or more (spec 053). */
  withChecks = true,
): Promise<{
  spec: Spec;
  works: SpecWork[];
  decisions: DecisionRecord[];
  checks: {
    state: 'none' | 'pending' | 'success' | 'failure' | 'not_started';
    url: string | null;
  } | null;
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
  const checks =
    withChecks && row.pr_number
      ? await deps.work.checks(row.project_id, row.pr_number).catch(() => null)
      : null;
  return { spec: await toSpec(deps, row), works: await deps.work.works(id), decisions, checks };
}

/** What a spec's pull request changes, file by file, read at the code host when someone looks (053). */
export async function filesOf(deps: SpecsDeps, person: Person, id: string): Promise<ChangedFiles> {
  const row = await ownRow(deps, person, id);
  if (!row.pr_number || !deps.work.files) return { files: [], more: false };
  return deps.work.files(row.project_id, row.pr_number);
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
  const named = (states: readonly string[], order: string) =>
    withSystem(deps.db, async (c) => {
      const found = await c.query<{ number: string; title: string }>(
        `select number, title from specs where project_id = $1 and id <> $2
           and state = any($3) order by position ${order} limit 20`,
        [row.project_id, row.id, states],
      );
      return found.rows.map((s) => `${s.number} ${s.title}`);
    });
  const open = await named(['proposed', 'validated', 'in_progress', 'to_review'], 'asc');
  const dropped = await named(['abandoned'], 'desc');
  // The person's words settle the verdict: without them, a review once proposed to undo a change
  // the person had asked for and accepted (037).
  const words = await wordsOf(deps.db, row.id);
  const rules = await rulesOf(deps, row.project_id);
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
        words,
        open,
        dropped,
        fallback: rules.fallback,
        // A goal's try is measured before the next one, and the goal proposes it itself (076).
        propose: rules.level !== 'signal' && row.proposed_by !== 'goal',
      },
    )
    .catch((error: unknown) => {
      deps.onFailure?.('review_start_failed', error);
      return null;
    });
  if (!started) {
    // An agent works on another spec: the review goes after it, instead of being lost (038).
    if (await deps.work.busy(row.project_id)) await setDue(deps.db, row.id, 'review');
    return;
  }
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
