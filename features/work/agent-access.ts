import { openConnection } from '@pono/keys';
import { findProject } from '@pono/projects';
import { AppError, recordJournal, withAccount, type Database } from '@pono/platform';
import { issuePass, openSandbox, sandboxOf, type WorkDeps } from './application.ts';
import { networkAllowList } from './domain.ts';
import { includedHosts, openAllowance, trialLeft } from './included.ts';
import type { AgentRuntime, AgentSignIn, IncludedAgent } from './ports.ts';
import { beginSignIn, finishSignIn, signInState, signOut, type SignInState } from './sign-in.ts';

/**
 * How an agent reaches its model in a project (spec 063): with the person's own sign-in made in
 * the sandbox, or, until they made one, with the secret they pasted earlier, through the relay.
 * The included agent needs neither: it draws on the person's trial (spec 064).
 */

interface Person {
  id: string;
  login: string;
}
type Agent = AgentRuntime['agent'];

/** What the project remembers of a sign-in: never the credential. */
export interface ProjectSignIn {
  agent: Agent;
  signedInAt: Date | null;
  endsAt: Date | null;
}

const signInOf = (deps: Pick<WorkDeps, 'runtimes'>, agent: Agent): AgentSignIn => {
  const signIn = deps.runtimes.find((r) => r.agent === agent)?.signIn;
  if (!signIn) throw new AppError('sign_in_unavailable', 409);
  return signIn;
};

/** The agents a person can sign in to in this project, and what is known of each, without waking it. */
export async function projectSignIns(
  deps: Pick<WorkDeps, 'db' | 'runtimes'>,
  person: Person,
  slug: string,
): Promise<ProjectSignIn[]> {
  const project = await findProject(deps.db, person.id, slug);
  const kept = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{ agent: Agent; signed_in_at: Date; ends_at: Date | null }>(
      'select agent, signed_in_at, ends_at from agent_sign_ins where project_id = $1',
      [project.id],
    );
    return found.rows;
  });
  return deps.runtimes
    .filter((r) => r.signIn)
    .map(({ agent }) => {
      const row = kept.find((k) => k.agent === agent);
      return { agent, signedInAt: row?.signed_in_at ?? null, endsAt: row?.ends_at ?? null };
    });
}

async function remember(
  deps: WorkDeps,
  person: Person,
  project: { id: string; slug: string },
  agent: Agent,
  state: SignInState,
) {
  await withAccount(deps.db, person.id, async (c) => {
    if (!state.signedIn) {
      const gone = await c.query(
        'delete from agent_sign_ins where project_id = $1 and agent = $2',
        [project.id, agent],
      );
      if (!gone.rowCount) return;
    } else {
      const kept = await c.query<{ fresh: boolean }>(
        `insert into agent_sign_ins (project_id, agent, account_id, ends_at) values ($1, $2, $3, $4)
         on conflict (project_id, agent) do update set ends_at = excluded.ends_at
         returning (xmax = 0) as fresh`,
        [project.id, agent, person.id, state.endsAt],
      );
      if (!kept.rows[0]?.fresh) return;
    }
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: state.signedIn ? 'agent.signed_in' : 'agent.signed_out',
      subject: project.slug,
      data: { agent },
    });
  });
}

/** The project's sandbox, open, reaching the provider of this agent and nothing more than before. */
async function openFor(
  deps: WorkDeps,
  person: Person,
  slug: string,
  reach: Pick<AgentSignIn | IncludedAgent, 'network'>,
) {
  const project = await findProject(deps.db, person.id, slug);
  let sandbox = await sandboxOf(deps, person, slug);
  if (sandbox.state !== 'running') sandbox = await openSandbox(deps, person, slug);
  if (sandbox.state !== 'running' || !sandbox.externalId)
    throw new AppError(sandbox.failure ?? 'sandbox_not_running', 409);
  if (reach.network.some((host) => !sandbox.network.includes(host))) {
    const base = sandbox.network.length ? sandbox.network : networkAllowList(deps.relayUrl);
    const network = [...new Set([...base, ...reach.network])];
    await deps.host.setNetwork(sandbox.externalId, network);
    await withAccount(deps.db, person.id, (c) =>
      c.query('update sandboxes set network = $2, updated_at = now() where project_id = $1', [
        project.id,
        network,
      ]),
    );
  }
  return { project, externalId: sandbox.externalId };
}

/** Starts the sign-in and gives the link the person opens at the provider. */
export async function startAgentSignIn(
  deps: WorkDeps,
  person: Person,
  slug: string,
  agent: Agent,
): Promise<{ url: string }> {
  const signIn = signInOf(deps, agent);
  const { externalId } = await openFor(deps, person, slug, signIn);
  return beginSignIn(deps.host, externalId, signIn);
}

export async function finishAgentSignIn(
  deps: WorkDeps,
  person: Person,
  slug: string,
  agent: Agent,
  code: string,
): Promise<ProjectSignIn> {
  const signIn = signInOf(deps, agent);
  const { project, externalId } = await openFor(deps, person, slug, signIn);
  const state = await finishSignIn(deps.host, externalId, signIn, code);
  await remember(deps, person, project, agent, state);
  return { agent, signedInAt: new Date(), endsAt: state.endsAt };
}

/** Removes the credential from the sandbox; a sandbox that is gone took it along. */
export async function endAgentSignIn(
  deps: WorkDeps,
  person: Person,
  slug: string,
  agent: Agent,
): Promise<void> {
  const signIn = signInOf(deps, agent);
  const project = await findProject(deps.db, person.id, slug);
  const { externalId } = await sandboxOf(deps, person, slug);
  if (externalId) {
    await openFor(deps, person, slug, signIn);
    await signOut(deps.host, externalId, signIn);
  }
  await remember(deps, person, project, agent, { signedIn: false, endsAt: null });
}

/**
 * The network an agent needs besides the project's own: nothing until the person signed in there,
 * so that a project on the relay keeps its closed list.
 */
export async function signInHosts(
  deps: Pick<WorkDeps, 'db' | 'runtimes' | 'included'>,
  person: Person,
  slug: string,
): Promise<string[]> {
  const signed = (await projectSignIns(deps, person, slug)).filter((s) => s.signedInAt);
  const project = await findProject(deps.db, person.id, slug);
  return [
    ...signed.flatMap((s) => [...signInOf(deps, s.agent).network]),
    ...(await includedHosts(deps, project.id)),
  ];
}

/**
 * The agent's variables and its pass for one session. The sign-in is asked to the agent's own
 * program, in the sandbox, each time a session starts: it may have ended since.
 */
export async function agentAccess(
  deps: WorkDeps,
  person: Person,
  slug: string,
  agent: Agent,
  externalId: string,
): Promise<{ pass: string; environment: Record<string, string> }> {
  const project = await findProject(deps.db, person.id, slug);
  const included = deps.runtimes.find((r) => r.agent === agent)?.included;
  if (included) {
    const { pass } = await issuePass(deps, person, slug, agent);
    await openFor(deps, person, slug, included);
    const ready = await deps.host.run(externalId, included.prepare, 20_000);
    if (!ready.stdout.includes('included-ready')) throw new AppError('environment_failed', 502);
    await openAllowance(deps, person.id, externalId);
    return { pass, environment: included.environment() };
  }
  const signIn = deps.runtimes.find((r) => r.agent === agent)?.signIn;
  const known = signIn
    ? (await projectSignIns(deps, person, slug)).find((s) => s.agent === agent)?.signedInAt
    : null;
  if (signIn && known) {
    const state = await signInState(deps.host, externalId, signIn);
    await remember(deps, person, project, agent, state);
    if (state.signedIn) {
      // The pass still opens Pono's own tools to the agent.
      const { pass } = await issuePass(deps, person, slug, agent);
      return { pass, environment: signIn.environment() };
    }
  }
  if (!(await openConnection(deps.db, deps.vault, person.id, agent).catch(() => null)))
    throw new AppError('agent_not_connected', 409);
  return issuePass(deps, person, slug, agent);
}

/** The agents the person signed in to in at least one project. */
export async function signedInAgents(db: Database, accountId: string): Promise<Agent[]> {
  return withAccount(db, accountId, async (c) => {
    const found = await c.query<{ agent: Agent }>(
      'select distinct agent from agent_sign_ins where account_id = $1',
      [accountId],
    );
    return found.rows.map((r) => r.agent);
  });
}

/** Whether a work may start: a sign-in known in this project, or a secret pasted earlier. */
export async function mayWork(
  deps: WorkDeps,
  person: Person,
  slug: string,
  agent: Agent,
): Promise<boolean> {
  if (deps.runtimes.find((r) => r.agent === agent)?.included) {
    if (!deps.included) return false;
    if ((await trialLeft(deps, person.id)) === 0) throw new AppError('trial_spent', 409);
    return true;
  }
  if ((await projectSignIns(deps, person, slug)).some((s) => s.agent === agent && s.signedInAt))
    return true;
  return Boolean(await openConnection(deps.db, deps.vault, person.id, agent).catch(() => null));
}
