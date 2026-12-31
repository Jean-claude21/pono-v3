import { createHash, randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import type { CodingAgent, CriterionVerdict } from '@pono/contracts';
import { mirrorDir } from './changes.ts';
import { closeAllowance } from './included.ts';
import { openConnection } from '@pono/keys';
import type { ImagesDeps } from '@pono/images';
import type { SecretsDeps } from '@pono/secrets';
import { findProject, type Project } from '@pono/projects';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Scoped,
  type Vault,
} from '@pono/platform';
import {
  IDLE_MINUTES,
  networkAllowList,
  PASS_PREFIX,
  PassShape,
  prepareCommand,
  PREVIEW_PORT,
  PREVIEW_TTL_SECONDS,
  sandboxName,
  stateFromHost,
  type HostStatus,
  type SandboxState,
  type AgentSkill,
} from './domain.ts';
import type {
  AgentRuntime,
  BridgeConnector,
  Camera,
  CodeHost,
  DatabaseBranches,
  SandboxHost,
  IncludedAllowance,
} from './ports.ts';
import { interruptProjectWorks } from './works.ts';

export interface WorkDeps {
  db: Database;
  vault: Vault;
  host: SandboxHost;
  /** The images the agent can find, place and generate (spec 018b); absent, no image tools. */
  images?: ImagesDeps;
  /** The skills on in a project, `proposed` by its method (spec 038e); absent, only those. */
  skills?: (
    accountId: string,
    projectId: string,
    proposed: readonly string[],
  ) => Promise<AgentSkill[]>;
  /** What the agent may read at the tools the person linked (spec 038f); absent, nothing. */
  outside?: {
    /** `reads`: only what that linked server lets read (spec 073). */
    list(
      projectId: string,
      reads?: string,
    ): Promise<{ name: string; description: string; inputSchema: Record<string, unknown> }[]>;
    call(
      projectId: string,
      name: string,
      args: Record<string, unknown>,
      reads?: string,
    ): Promise<{ text: string; failed: boolean }>;
  };
  /** The person's standing instructions for the agent of a project (spec 073); null: none. */
  instructions?: (projectId: string) => Promise<string | null>;
  /** The application's secrets (spec 021); absent, the agent gets none and cannot ask. */
  secrets?: SecretsDeps;
  /** Photographs the application of a work (spec 010); absent, steps have no image. */
  camera?: Camera;
  /** Links to the bridge that runs the agent in a sandbox. */
  bridge: BridgeConnector;
  /** The project's code (spec 008): absent, the agent works in an empty folder. */
  changes?: {
    mirrorsDir: string;
    code: CodeHost;
    /** Absent: no database branch is given to the agent. */
    databases?: DatabaseBranches;
  };
  runtimes: readonly AgentRuntime[];
  /** Absent: no agent is included, each person brings their own (spec 064). */
  included?: IncludedAllowance;
  /** The relay's public address, as the sandbox reaches it (`…/relay/model`). */
  relayUrl: string;
  /** Told why a sandbox failed (host status and path only, never a secret), for Pono's own logs. */
  onFailure?: (code: string, error: unknown) => void;
  /** Told when a work has ended and its commits were delivered (specs follow their works). */
  onWorkEnded?: (work: { id: string; specId: string | null }) => Promise<void>;
  /** Told last, whatever the session was: the agent of that project may be free (spec 073). */
  onFree?: (projectId: string) => Promise<void>;
  /** Told when the separate verifier answered (spec 018): one verdict per criterion, or null. */
  onVerified?: (verified: {
    workId: string;
    specId: string;
    items: CriterionVerdict[] | null;
    /** The captures the verifier saw (the quality bench keeps them, spec 024). */
    captures: { label: string; data: string; mimeType: string }[];
    /** Where the journeys broke, with what the browser said (spec 076). */
    broken: string[];
  }) => Promise<void>;
  /** Told when a blind judge answered (spec 024): its raw answer, or null when it failed. */
  onJudged?: (judged: { workId: string; specId: string; text: string | null }) => Promise<void>;
  /** Told when a check's session answered (spec 050): its raw answer, or null when it failed. */
  onStep?: (step: {
    workId: string;
    specId: string;
    step: string;
    text: string | null;
  }) => Promise<void>;
  /** Told when a session that reads for a sentence ended (spec 073): its answer, or why it has none. */
  onAsked?: (asked: { ref: string; text: string | null; failure: string | null }) => Promise<void>;
  /** Told when the review session answered (spec 019): the review read, or null when unreadable. */
  onReviewed?: (reviewed: {
    workId: string;
    specId: string;
    answer: {
      summary: string;
      lessons: string[];
      planChanges: string[];
      next: { title: string; request: string; criteria: string[]; tasks: string[] } | null;
    } | null;
    propose: boolean;
  }) => Promise<void>;
  /** Told when a branch's checks ended red (spec 018): the failed checks and the method's retries. */
  onChecksFailed?: (event: {
    fullName: string;
    branch: string;
    failed: string[];
    retries: number;
  }) => Promise<void>;
  /** Told when the checks of any branch ended, the shared ones included (spec 028). */
  onBranchChecks?: (event: { fullName: string; branch: string; red: boolean }) => Promise<void>;
  /** Given each verified delivery of the code host, as it came (spec 049). */
  onDelivery?: (body: string, headers: Headers) => Promise<void> | void;
  /** Told when the code host says a pull request was merged or closed. */
  onPullRequestClosed?: (event: {
    fullName: string;
    branch: string;
    merged: boolean;
  }) => Promise<void>;
  /** Waits between two looks at a sandbox being created; tests pass a no-op. */
  pause?: (ms: number) => Promise<void>;
  /** How long an agent may say nothing before its turn is interrupted; ten minutes without it. */
  silenceMs?: number;
  /** Before a second try at a capture that did not come (076). */
  retakeMs?: number;
}

interface Person {
  id: string;
  login: string;
}

export interface Sandbox {
  state: SandboxState;
  externalId: string | null;
  failure: string | null;
  network: string[];
}

interface SandboxRow {
  external_id: string | null;
  state: Exclude<SandboxState, 'none'>;
  failure: string | null;
  network: string[];
}

const NONE: Sandbox = { state: 'none', externalId: null, failure: null, network: [] };

const toSandbox = (row: SandboxRow): Sandbox => ({
  state: row.state,
  externalId: row.external_id,
  failure: row.failure,
  network: row.network,
});

async function readRow(c: Scoped, projectId: string): Promise<Sandbox> {
  const result = await c.query<SandboxRow>(
    'select external_id, state, failure, network from sandboxes where project_id = $1',
    [projectId],
  );
  return result.rows[0] ? toSandbox(result.rows[0]) : NONE;
}

async function save(
  db: Database,
  person: Person,
  project: Project,
  patch: {
    state: Exclude<SandboxState, 'none'>;
    externalId?: string | null;
    failure?: string | null;
    network?: string[];
  },
  journal?: { kind: string; data?: Record<string, unknown> },
): Promise<void> {
  await withAccount(db, person.id, async (c) => {
    await c.query(
      `insert into sandboxes (project_id, account_id, external_id, state, failure, network)
       values ($1, $2, $3, $4, $5, coalesce($6::text[], '{}'::text[]))
       on conflict (project_id) do update set
         state = excluded.state,
         external_id = case when $7::boolean then excluded.external_id else sandboxes.external_id end,
         failure = excluded.failure,
         network = coalesce($6::text[], sandboxes.network),
         updated_at = now()`,
      [
        project.id,
        person.id,
        patch.externalId ?? null,
        patch.state,
        patch.failure ?? null,
        patch.network ?? null,
        patch.externalId !== undefined,
      ],
    );
    if (journal) {
      await recordJournal(c, {
        accountId: person.id,
        actor: person.login,
        kind: journal.kind,
        subject: project.slug,
        ...(journal.data ? { data: journal.data } : {}),
      });
    }
  });
}

/**
 * The sandbox as it is now. The host pauses a sandbox by itself after a while without activity,
 * so a running one is checked with the host before being shown.
 */
export async function sandboxOf(deps: WorkDeps, person: Person, slug: string): Promise<Sandbox> {
  const project = await findProject(deps.db, person.id, slug);
  const sandbox = await withAccount(deps.db, person.id, (c) => readRow(c, project.id));
  if (sandbox.state !== 'running' || !sandbox.externalId) return sandbox;
  const status = await deps.host.status(sandbox.externalId).catch(() => 'running' as const);
  const now = status === null ? 'failed' : stateFromHost(status);
  if (now === sandbox.state) return sandbox;
  await save(deps.db, person, project, {
    state: now,
    failure: status === null ? 'sandbox_gone' : null,
  });
  return { ...sandbox, state: now, failure: status === null ? 'sandbox_gone' : null };
}

/** Opens the project's sandbox: creates and prepares it the first time, wakes it afterwards. */
export async function openSandbox(deps: WorkDeps, person: Person, slug: string): Promise<Sandbox> {
  const project = await findProject(deps.db, person.id, slug);
  const current = await withAccount(deps.db, person.id, (c) => readRow(c, project.id));
  if (current.externalId && (current.state === 'running' || current.state === 'paused')) {
    try {
      await deps.host.wake(current.externalId);
      await save(deps.db, person, project, { state: 'running' }, { kind: 'sandbox.resumed' });
      return sandboxOf(deps, person, slug);
    } catch {
      // Gone at the host: created again below.
    }
  }
  if (current.state === 'preparing') throw new AppError('sandbox_busy', 409);
  return create(deps, person, project);
}

async function create(deps: WorkDeps, person: Person, project: Project): Promise<Sandbox> {
  const network = networkAllowList(deps.relayUrl);
  await save(deps.db, person, project, { state: 'preparing', externalId: null, network });
  let externalId: string | null = null;
  try {
    const created = await deps.host.create({
      name: sandboxName(project.slug, project.id),
      metadata: { project: project.id },
      idleMinutes: IDLE_MINUTES,
    });
    externalId = created.externalId;
    await save(deps.db, person, project, { state: 'preparing', externalId });
    // Kept after the sandbox is stopped, for its spend at the host (spec 013).
    await withAccount(deps.db, person.id, (c) =>
      c.query(
        'insert into sandbox_instances (external_id, project_id, account_id) values ($1, $2, $3) on conflict do nothing',
        [externalId, project.id, person.id],
      ),
    );
    await untilRunning(deps, externalId, created.status);
    await deps.host.setNetwork(externalId, network);
    // The included agent is heavy: it is installed at its first work only.
    const packages = deps.runtimes.flatMap((runtime) => (runtime.included ? [] : runtime.packages));
    const built = await deps.host.run(externalId, prepareCommand(packages), 300_000);
    if (built.exitCode !== 0 || !built.stdout.includes('pono-ready')) {
      throw new AppError('environment_failed', 502);
    }
    await save(
      deps.db,
      person,
      project,
      { state: 'running', network },
      { kind: 'sandbox.opened', data: { network } },
    );
  } catch (error) {
    const code = error instanceof AppError ? error.code : 'host_failed';
    deps.onFailure?.(code, error);
    await save(
      deps.db,
      person,
      project,
      { state: 'failed', failure: code },
      { kind: 'sandbox.failed', data: { code } },
    );
  }
  return withAccount(deps.db, person.id, (c) => readRow(c, project.id));
}

async function untilRunning(deps: WorkDeps, externalId: string, first: HostStatus) {
  const pause = deps.pause ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  let status: HostStatus | null = first;
  for (let i = 0; status !== 'running' && i < 60; i += 1) {
    if (status === 'failed' || status === null) throw new AppError('host_failed', 502);
    if (status === 'sleeping' || status === 'stopped') await deps.host.wake(externalId);
    await pause(2000);
    status = await deps.host.status(externalId);
  }
  if (status !== 'running') throw new AppError('host_failed', 502);
}

export async function pauseSandbox(deps: WorkDeps, person: Person, slug: string): Promise<Sandbox> {
  const project = await findProject(deps.db, person.id, slug);
  const current = await withAccount(deps.db, person.id, (c) => readRow(c, project.id));
  if (current.state !== 'running' || !current.externalId)
    throw new AppError('sandbox_not_running', 409);
  await deps.host.sleep(current.externalId);
  await save(deps.db, person, project, { state: 'paused' }, { kind: 'sandbox.paused' });
  return { ...current, state: 'paused' };
}

/** Deletes the sandbox at the host and revokes its passes; the next work creates a new one. */
export async function stopSandbox(deps: WorkDeps, person: Person, slug: string): Promise<Sandbox> {
  const project = await findProject(deps.db, person.id, slug);
  const current = await withAccount(deps.db, person.id, (c) => readRow(c, project.id));
  if (current.state === 'none' || current.state === 'stopped') return current;
  if (current.state === 'preparing') throw new AppError('sandbox_busy', 409);
  if (current.externalId) {
    await closeAllowance(deps, current.externalId);
    await deps.host.destroy(current.externalId);
  }
  await interruptProjectWorks(deps.db, project.id, 'sandbox_stopped');
  await withAccount(deps.db, person.id, (c) =>
    c.query(
      'update model_passes set revoked_at = now() where project_id = $1 and revoked_at is null',
      [project.id],
    ),
  );
  // The sign-ins lived in the sandbox: they went with it.
  await withAccount(deps.db, person.id, (c) =>
    c.query('delete from agent_sign_ins where project_id = $1', [project.id]),
  );
  await withAccount(deps.db, person.id, (c) =>
    c.query('update sandboxes set bridge_url = null, bridge_sealed = null where project_id = $1', [
      project.id,
    ]),
  );
  await save(
    deps.db,
    person,
    project,
    { state: 'stopped', externalId: null, failure: null },
    { kind: 'sandbox.stopped' },
  );
  return withAccount(deps.db, person.id, (c) => readRow(c, project.id));
}

/** A signed link to the application in the sandbox; refused while nothing listens on its port. */
export async function previewSandbox(
  deps: WorkDeps,
  person: Person,
  slug: string,
): Promise<{ url: string; expiresAt: Date }> {
  const sandbox = await sandboxOf(deps, person, slug);
  if (sandbox.state !== 'running' || !sandbox.externalId)
    throw new AppError('sandbox_not_running', 409);
  const probe = await deps.host.run(
    sandbox.externalId,
    `curl -s -o /dev/null -m 5 -w '%{http_code}' http://127.0.0.1:${PREVIEW_PORT}/ || true`,
    20_000,
  );
  if (!/^[1-5]\d\d$/.test(probe.stdout.trim())) throw new AppError('preview_unavailable', 409);
  return deps.host.previewLink(sandbox.externalId, PREVIEW_PORT, PREVIEW_TTL_SECONDS);
}

export const passHash = (pass: string) => createHash('sha256').update(pass).digest('hex');

/**
 * A new pass for an agent of a running sandbox. Returned once, kept only as its hash; the launcher
 * (007) puts it in the agent's environment instead of the person's token.
 */
export async function issuePass(
  deps: WorkDeps,
  person: Person,
  slug: string,
  agent: AgentRuntime['agent'],
): Promise<{ pass: string; environment: Record<string, string> }> {
  const runtime = deps.runtimes.find((r) => r.agent === agent);
  if (!runtime) throw new AppError('agent_unavailable', 409);
  const project = await findProject(deps.db, person.id, slug);
  const sandbox = await withAccount(deps.db, person.id, (c) => readRow(c, project.id));
  if (sandbox.state !== 'running') throw new AppError('sandbox_not_running', 409);
  const pass = PASS_PREFIX + randomBytes(32).toString('base64url');
  await withAccount(deps.db, person.id, (c) =>
    c.query(
      'insert into model_passes (project_id, account_id, agent, pass_hash) values ($1, $2, $3, $4)',
      [project.id, person.id, agent, passHash(pass)],
    ),
  );
  return { pass, environment: runtime.environment(pass, deps.relayUrl) };
}

export interface PassGrant {
  runtime: AgentRuntime;
  /** The person's real connection (token, or the agent's login file). Never leaves the relay. */
  connection: string;
  accountId: string;
  projectId: string;
  agent: CodingAgent;
}

/** Who holds a pass; `null` when it is unknown or revoked, or the sandbox is not open. */
async function holderOf(
  deps: Pick<WorkDeps, 'db' | 'vault' | 'runtimes'>,
  pass: string,
): Promise<{
  grant: Omit<PassGrant, 'connection'>;
  connection: string | null;
  working: boolean;
} | null> {
  if (!PassShape.safeParse(pass).success) return null;
  const row = await withSystem(deps.db, async (c) => {
    const result = await c.query<{
      account_id: string;
      project_id: string;
      agent: CodingAgent;
      working: boolean;
    }>(
      `select p.account_id, p.project_id, p.agent,
         exists (select 1 from works w where w.project_id = p.project_id and w.agent = p.agent
                 and w.state in ('starting', 'running')) as working
       from model_passes p join sandboxes s on s.project_id = p.project_id
       where p.pass_hash = $1 and p.revoked_at is null and s.state in ('running', 'paused')`,
      [passHash(pass)],
    );
    return result.rows[0] ?? null;
  });
  const runtime = row && deps.runtimes.find((r) => r.agent === row.agent);
  if (!runtime) return null;
  const connection = await openConnection(deps.db, deps.vault, row.account_id, row.agent).catch(
    () => null,
  );
  return {
    grant: { runtime, accountId: row.account_id, projectId: row.project_id, agent: row.agent },
    connection,
    working: row.working,
  };
}

/**
 * What the model relay needs for a pass: the runtime and the person's real token. `null` (refused)
 * when nobody holds the pass, or the person disconnected the agent.
 */
export async function authorizePass(
  deps: Pick<WorkDeps, 'db' | 'vault' | 'runtimes'>,
  pass: string,
): Promise<PassGrant | null> {
  const holder = await holderOf(deps, pass);
  return holder?.connection ? { ...holder.grant, connection: holder.connection } : null;
}

/**
 * Who may use Pono's tools with a pass. An agent signed in in its sandbox (063) or included (064)
 * leaves no token at Pono: it has the tools while it works.
 */
export async function authorizeTools(
  deps: Pick<WorkDeps, 'db' | 'vault' | 'runtimes'>,
  pass: string,
): Promise<Omit<PassGrant, 'connection'> | null> {
  const holder = await holderOf(deps, pass);
  return holder && (holder.connection || holder.working) ? holder.grant : null;
}

/**
 * Before a project is deleted (spec 022b): refuses while an agent works, then destroys every
 * sandbox instance the project had and its mirror. What is already gone counts as done.
 */
export async function forgetProjectWork(
  deps: WorkDeps,
  input: { accountId: string; projectId: string; repository: string | null },
): Promise<void> {
  const { live, instances } = await withAccount(deps.db, input.accountId, async (c) => ({
    live: (
      await c.query(
        "select 1 from works where project_id = $1 and state in ('starting', 'running') limit 1",
        [input.projectId],
      )
    ).rowCount,
    instances: (
      await c.query<{ external_id: string }>(
        `select external_id from sandbox_instances where project_id = $1
         union select external_id from sandboxes where project_id = $1 and external_id is not null`,
        [input.projectId],
      )
    ).rows.map((r) => r.external_id),
  }));
  if (live) throw new AppError('work_running', 409);
  for (const id of instances) {
    await closeAllowance(deps, id);
    await deps.host.destroy(id);
  }
  if (deps.changes && input.repository) {
    // A git that is still reading it holds it for a moment.
    await rm(mirrorDir(deps.changes, input.repository), {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
  }
}

/** Every sandbox instance and its project, for the spend at the host (spec 013). */
export async function sandboxInstances(
  db: Database,
): Promise<{ externalId: string; projectId: string; projectSlug: string; accountId: string }[]> {
  return withSystem(db, async (c) => {
    const found = await c.query<{
      external_id: string;
      project_id: string;
      slug: string;
      account_id: string;
    }>(
      `select i.external_id, i.project_id, p.slug, i.account_id from sandbox_instances i
       join projects p on p.id = i.project_id`,
    );
    return found.rows.map((r) => ({
      externalId: r.external_id,
      projectId: r.project_id,
      projectSlug: r.slug,
      accountId: r.account_id,
    }));
  });
}
