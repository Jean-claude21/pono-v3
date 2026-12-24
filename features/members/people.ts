import { createHash, randomBytes } from 'node:crypto';
import type { InviteResponse, PeopleResponse } from '@pono/contracts';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  INVITE_DAYS,
  MAX_INVITES,
  MAX_MEMBERS,
  RoleInput,
  TOKEN,
  UUID,
  type Role,
} from './domain.ts';

export interface Person {
  id: string;
  login: string;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

function roleOf(input: unknown): Role {
  const parsed = RoleInput.safeParse(input);
  if (!parsed.success) throw new AppError('role_invalid', 400);
  return parsed.data.role;
}

/** Who is on the owner's project, and the invitations not used yet. */
export async function readPeople(
  db: Database,
  owner: Person,
  slug: string,
): Promise<PeopleResponse> {
  const project = await findProject(db, owner.id, slug);
  // As the system: a member's login is on their own account.
  return withSystem(db, async (c) => {
    const members = await c.query<{ id: string; login: string; role: Role; joined_at: Date }>(
      `select a.id, a.login, m.role, m.joined_at from project_members m
       join accounts a on a.id = m.member_id where m.project_id = $1 order by m.joined_at`,
      [project.id],
    );
    const invites = await c.query<{ id: string; role: Role; expires_at: Date }>(
      `select id, role, expires_at from project_invites
       where project_id = $1 and expires_at > now() order by created_at`,
      [project.id],
    );
    return {
      members: members.rows.map((r) => ({
        id: r.id,
        login: r.login,
        role: r.role,
        joinedAt: r.joined_at.toISOString(),
      })),
      invites: invites.rows.map((r) => ({
        id: r.id,
        role: r.role,
        expiresAt: r.expires_at.toISOString(),
      })),
    };
  });
}

/** A link the owner sends themselves: shown once, only its hash is kept. */
export async function invite(
  deps: { db: Database; publicUrl: string },
  owner: Person,
  slug: string,
  input: unknown,
): Promise<{ url: string }> {
  const role = roleOf(input);
  const project = await findProject(deps.db, owner.id, slug);
  const token = randomBytes(32).toString('base64url');
  await withAccount(deps.db, owner.id, async (c) => {
    await c.query('select 1 from projects where id = $1 for update', [project.id]);
    await c.query('delete from project_invites where project_id = $1 and expires_at <= now()', [
      project.id,
    ]);
    const open = await c.query<{ n: number }>(
      'select count(*)::int as n from project_invites where project_id = $1',
      [project.id],
    );
    if (open.rows[0]!.n >= MAX_INVITES) throw new AppError('too_many_invites', 409);
    await c.query(
      `insert into project_invites (project_id, account_id, role, token_hash, expires_at)
       values ($1, $2, $3, $4, now() + make_interval(days => $5))`,
      [project.id, owner.id, role, hash(token), INVITE_DAYS],
    );
    await recordJournal(c, {
      accountId: owner.id,
      actor: owner.login,
      kind: 'member.invited',
      subject: project.slug,
      data: { role },
    });
  });
  return { url: `${deps.publicUrl.replace(/\/$/, '')}/invite/${token}` };
}

export async function cancelInvite(
  db: Database,
  owner: Person,
  slug: string,
  id: string,
): Promise<void> {
  const project = await findProject(db, owner.id, slug);
  if (!UUID.test(id)) throw new AppError('not_found', 404);
  const gone = await withAccount(db, owner.id, (c) =>
    c.query('delete from project_invites where id = $1 and project_id = $2', [id, project.id]),
  );
  if (!gone.rowCount) throw new AppError('not_found', 404);
}

export async function changeRole(
  db: Database,
  owner: Person,
  slug: string,
  memberId: string,
  input: unknown,
): Promise<void> {
  const role = roleOf(input);
  const project = await findProject(db, owner.id, slug);
  if (!UUID.test(memberId)) throw new AppError('not_found', 404);
  await withAccount(db, owner.id, async (c) => {
    const changed = await c.query(
      'update project_members set role = $3 where project_id = $1 and member_id = $2',
      [project.id, memberId, role],
    );
    if (!changed.rowCount) throw new AppError('not_found', 404);
    await recordJournal(c, {
      accountId: owner.id,
      actor: owner.login,
      kind: 'member.role_changed',
      subject: project.slug,
      data: { role },
    });
  });
}

/** Closed at once: every request of a member reads this row first. */
export async function removeMember(
  db: Database,
  owner: Person,
  slug: string,
  memberId: string,
): Promise<void> {
  const project = await findProject(db, owner.id, slug);
  if (!UUID.test(memberId)) throw new AppError('not_found', 404);
  await withAccount(db, owner.id, async (c) => {
    const gone = await c.query(
      'delete from project_members where project_id = $1 and member_id = $2',
      [project.id, memberId],
    );
    if (!gone.rowCount) throw new AppError('not_found', 404);
    await recordJournal(c, {
      accountId: owner.id,
      actor: owner.login,
      kind: 'member.removed',
      subject: project.slug,
    });
  });
}

interface InviteRow {
  id: string;
  project_id: string;
  account_id: string;
  role: Role;
  name: string;
  login: string;
}
const OPEN_INVITE = `select i.id, i.project_id, i.account_id, i.role, p.name, a.login
  from project_invites i join projects p on p.id = i.project_id
  join accounts a on a.id = i.account_id
  where i.token_hash = $1 and i.expires_at > now()`;

/** What a link invites to, before accepting. Unknown, used, cancelled or late: not found. */
export async function readInvite(
  db: Database,
  person: Person,
  token: string,
): Promise<InviteResponse> {
  if (!TOKEN.test(token)) throw new AppError('not_found', 404);
  const row = await withSystem(
    db,
    async (c) => (await c.query<InviteRow>(OPEN_INVITE, [hash(token)])).rows[0],
  );
  if (!row) throw new AppError('not_found', 404);
  return {
    project: row.name,
    owner: row.login,
    role: row.role,
    own: row.account_id === person.id,
  };
}

/** The link is spent and the person is on the project, together or not at all. */
export async function acceptInvite(
  db: Database,
  person: Person,
  token: string,
): Promise<{ project: string }> {
  if (!TOKEN.test(token)) throw new AppError('not_found', 404);
  return withSystem(db, async (c) => {
    // Locked: two people with the same link never both pass.
    const row = (await c.query<InviteRow>(`${OPEN_INVITE} for update of i, p`, [hash(token)]))
      .rows[0];
    if (!row) throw new AppError('not_found', 404);
    if (row.account_id === person.id) throw new AppError('invite_own', 409);
    const others = await c.query<{ n: number }>(
      `select count(*)::int as n from project_members where project_id = $1 and member_id <> $2`,
      [row.project_id, person.id],
    );
    if (others.rows[0]!.n >= MAX_MEMBERS) throw new AppError('too_many_members', 409);
    await c.query('delete from project_invites where id = $1', [row.id]);
    await c.query(
      `insert into project_members (project_id, account_id, member_id, role) values ($1, $2, $3, $4)
       on conflict (project_id, member_id) do update set role = excluded.role`,
      [row.project_id, row.account_id, person.id, row.role],
    );
    // The owner's journal names nobody: a member's name goes with their account.
    await recordJournal(c, {
      accountId: row.account_id,
      actor: 'member',
      kind: 'member.joined',
      data: { role: row.role },
    });
    return { project: row.project_id };
  });
}
