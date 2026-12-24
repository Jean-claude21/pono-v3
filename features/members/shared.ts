import type {
  Roadmap,
  RoadmapSpec,
  SharedProjectResponse,
  SharedProjectsResponse,
  SharedRoadmapResponse,
  SharedSpec,
  SharedSpecResponse,
} from '@pono/contracts';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { projectSites } from '@pono/releases';
import { roadmapOf, type RoadmapDeps } from '@pono/roadmap';
import { listSpecs, proposeSpec, specOf, type Spec, type SpecsDeps } from '@pono/specs';
import { proofOf } from '@pono/work';
import { ProposalInput, UUID, type Role } from './domain.ts';
import type { Person } from './people.ts';

export interface MembersDeps {
  db: Database;
  publicUrl: string;
  /** Absent when the sandbox is not configured: no spec to read or propose. */
  specs?: SpecsDeps | undefined;
  roadmap: RoadmapDeps;
}

interface Access {
  owner: Person;
  role: Role;
  project: { id: string; slug: string; name: string; idea: string };
}

/**
 * The one door of a member (spec 039): their row, read at every request. Every read below is then
 * made as the owner on this one project, and answered field by field.
 */
async function accessOf(db: Database, person: Person, projectId: string): Promise<Access> {
  if (!UUID.test(projectId)) throw new AppError('not_found', 404);
  const member = await withAccount(db, person.id, async (c) => {
    const found = await c.query<{ role: Role }>(
      'select role from project_members where project_id = $1 and member_id = $2',
      [projectId, person.id],
    );
    return found.rows[0];
  });
  if (!member) throw new AppError('not_found', 404);
  const row = await withSystem(db, async (c) => {
    const found = await c.query<{
      id: string;
      slug: string;
      name: string;
      idea: string;
      owner_id: string;
      login: string;
    }>(
      `select p.id, p.slug, p.name, p.idea, a.id as owner_id, a.login
       from projects p join accounts a on a.id = p.account_id where p.id = $1`,
      [projectId],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return {
    owner: { id: row.owner_id, login: row.login },
    role: member.role,
    project: { id: row.id, slug: row.slug, name: row.name, idea: row.idea },
  };
}

/** The projects others share with this person. */
export async function sharedProjects(
  db: Database,
  person: Person,
): Promise<SharedProjectsResponse> {
  return withSystem(db, async (c) => {
    const found = await c.query<{
      id: string;
      name: string;
      idea: string;
      login: string;
      role: Role;
    }>(
      `select p.id, p.name, p.idea, a.login, m.role from project_members m
       join projects p on p.id = m.project_id join accounts a on a.id = m.account_id
       where m.member_id = $1 order by m.joined_at desc`,
      [person.id],
    );
    return {
      projects: found.rows.map((r) => ({
        id: r.id,
        name: r.name,
        idea: r.idea,
        owner: r.login,
        role: r.role,
      })),
    };
  });
}

const lineOf = (spec: Spec): SharedSpec => ({
  id: spec.id,
  number: spec.number,
  title: spec.title,
  state: spec.state,
  // Why it waits (a limit, a budget, an error) is the owner's business.
  waitsForOwner: spec.gate !== null && spec.gate !== 'queued',
  proposer: spec.proposer,
  updatedAt: spec.updatedAt.toISOString(),
});

export async function sharedProject(
  deps: MembersDeps,
  person: Person,
  projectId: string,
): Promise<SharedProjectResponse> {
  const { owner, role, project } = await accessOf(deps.db, person, projectId);
  const { sites } = await projectSites({ db: deps.db }, owner.id, project.id);
  const specs = deps.specs ? await listSpecs(deps.specs, owner, project.slug) : [];
  return {
    project: { id: project.id, name: project.name, idea: project.idea, owner: owner.login, role },
    sites: sites.map(({ stage, address }) => ({ stage, address })),
    specs: specs.map(lineOf),
  };
}

export async function sharedSpec(
  deps: MembersDeps,
  person: Person,
  projectId: string,
  specId: string,
): Promise<SharedSpecResponse> {
  const { owner, project } = await accessOf(deps.db, person, projectId);
  if (!deps.specs) throw new AppError('not_found', 404);
  const { spec } = await specOf(deps.specs, owner, specId);
  // The owner has other projects: their specs are not this member's.
  if (spec.projectSlug !== project.slug) throw new AppError('not_found', 404);
  return {
    project: { id: project.id, name: project.name },
    spec: {
      ...lineOf(spec),
      request: spec.request,
      criteria: spec.criteria,
      tasks: spec.tasks,
      verdict: spec.verdict
        ? {
            state: spec.verdict.state,
            items: spec.verdict.items,
            workId: spec.verdict.workId,
            at: spec.verdict.at.toISOString(),
          }
        : null,
      summary: spec.review?.state === 'done' ? spec.review.summary : null,
    },
  };
}

/** A capture a verdict of this project rests on; one of the owner's other projects is not found. */
export async function sharedProof(
  deps: MembersDeps,
  person: Person,
  projectId: string,
  workId: string,
  n: number,
): Promise<{ mime: string; bytes: Buffer }> {
  const { owner, project } = await accessOf(deps.db, person, projectId);
  if (!UUID.test(workId)) throw new AppError('not_found', 404);
  const here = await withSystem(deps.db, (c) =>
    c.query('select 1 from works where id = $1 and project_id = $2', [workId, project.id]),
  );
  if (!here.rowCount) throw new AppError('not_found', 404);
  return proofOf(deps.db, owner, workId, n);
}

/** The plan as a member reads it: no link to the owner's code host, no limit of their agents. */
const planned = (spec: RoadmapSpec): RoadmapSpec => ({
  ...spec,
  pono: spec.pono
    ? {
        id: spec.pono.id,
        number: spec.pono.number,
        title: spec.pono.title,
        state: spec.pono.state,
        gate: spec.pono.gate,
        prNumber: null,
        prUrl: null,
        quota: null,
        autostart: null,
      }
    : null,
});
const asMember = (map: Roadmap): Roadmap => ({
  phases: map.phases.map((phase) => ({ ...phase, specs: phase.specs.map(planned) })),
  current: map.current,
  specs: map.specs,
  outside: map.outside.map(planned),
  decision: null,
  milestone: map.milestone,
  events: map.events,
});

export async function sharedRoadmap(
  deps: MembersDeps,
  person: Person,
  projectId: string,
): Promise<SharedRoadmapResponse> {
  const { owner, project } = await accessOf(deps.db, person, projectId);
  const read = await roadmapOf(deps.roadmap, owner, project.slug);
  return { readable: read.readable, roadmap: read.roadmap ? asMember(read.roadmap) : null };
}

/** A contributor's request: a proposed spec that only the owner's « yes » starts. */
export async function sharedPropose(
  deps: MembersDeps,
  person: Person,
  projectId: string,
  input: unknown,
): Promise<SharedSpec> {
  const { owner, role, project } = await accessOf(deps.db, person, projectId);
  if (role !== 'contributor') throw new AppError('member_reads_only', 403);
  const parsed = ProposalInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_spec', 400);
  if (!deps.specs) throw new AppError('sandbox_unconfigured', 503);
  return lineOf(
    await proposeSpec(deps.specs, owner, project.slug, parsed.data, 'member', person.id),
  );
}

/** The member goes by themselves; what they proposed stays. */
export async function leaveShared(db: Database, person: Person, projectId: string): Promise<void> {
  const { owner, project } = await accessOf(db, person, projectId);
  await withAccount(db, person.id, (c) =>
    c.query('delete from project_members where project_id = $1 and member_id = $2', [
      projectId,
      person.id,
    ]),
  );
  await withSystem(db, (c) =>
    recordJournal(c, {
      accountId: owner.id,
      actor: 'member',
      kind: 'member.left',
      subject: project.slug,
    }),
  );
}
