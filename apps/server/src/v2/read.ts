import { createHash, randomBytes } from 'node:crypto';
import { withSystem, type Database } from '@pono/platform';
import type { V2Project } from './plan.ts';

/** Reads the v2's people and projects; any write in this transaction is refused by Postgres. */
export async function readV2(v2: Database): Promise<{ people: string[]; projects: V2Project[] }> {
  const client = await v2.connect();
  try {
    await client.query('begin transaction read only');
    const people = await client.query<{ login: string }>(
      'select login from people order by created_at',
    );
    const projects = await client.query<{
      name: string;
      repository: string;
      hosting: string | null;
      owner: string;
    }>(
      `select p.name, p.repository, p.hosting_provider as hosting, pe.login as owner
       from projects p
       join members m on m.organization_id = p.organization_id
       join people pe on pe.id = m.person_id
       order by p.created_at`,
    );
    await client.query('commit');
    return { people: people.rows.map((r) => r.login), projects: projects.rows };
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** What the v3 already holds: accounts, and repositories already in a project. */
export async function readV3(v3: Database) {
  return withSystem(v3, async (c) => ({
    accounts: (await c.query<{ login: string }>('select login from accounts')).rows.map(
      (r) => r.login,
    ),
    repositories: (
      await c.query<{ login: string; repository: string }>(
        `select a.login, coalesce(p.source_repository, r.external_id) as repository
         from projects p join accounts a on a.id = p.account_id
         left join project_resources r on r.project_id = p.id and r.step = 'repository'
         where coalesce(p.source_repository, r.external_id) is not null`,
      )
    ).rows,
  }));
}

/** Imports one repository through the v3's import route, with a ten-minute session. */
export async function importThrough(
  v3: Database,
  options: { api: string; origin: string },
  login: string,
  repository: string,
): Promise<number> {
  const token = randomBytes(32).toString('base64url');
  const hash = createHash('sha256').update(token).digest('hex');
  await withSystem(v3, (c) =>
    c.query(
      `insert into sessions (token_hash, account_id, expires_at)
       select $1, id, now() + interval '10 minutes' from accounts where lower(login) = lower($2)`,
      [hash, login],
    ),
  );
  try {
    const response = await fetch(`${options.api}/v1/projects/import`, {
      method: 'POST',
      headers: {
        cookie: `pono_session=${token}`,
        origin: options.origin,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ repository }),
    });
    return response.status;
  } finally {
    await withSystem(v3, (c) => c.query('delete from sessions where token_hash = $1', [hash]));
  }
}
