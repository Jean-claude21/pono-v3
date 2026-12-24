import { AppError, withAccount, withSystem, type Database } from '@pono/platform';
import { ownVariables, type ReleasesDeps } from './application.ts';
import { OPEN, type Stage } from './domain.ts';

/** What the person has online for a project, as Pono noted it (spec 030): no host is called. */
export interface OnlineSite {
  stage: Stage;
  address: string;
  /** The person's own label for the hosting account. */
  account: string;
}

export async function projectSites(
  deps: Pick<ReleasesDeps, 'db' | 'watch'>,
  accountId: string,
  projectId: string,
): Promise<{
  sites: OnlineSite[];
  domain: { name: string; inService: boolean } | null;
  /** The variables Pono wrote at the host by itself. */
  variables: string[];
}> {
  return withSystem(deps.db, async (c) => {
    const sites = await c.query<OnlineSite>(
      `select s.stage, s.address, t.label as account from release_sites s
       join tool_accounts t on t.id = s.tool_id
       where s.project_id = $1 and s.external_id is not null and s.address is not null
       order by s.stage`,
      [projectId],
    );
    const domain = await c.query<{ name: string; state: string }>(
      'select name, state from release_domains where project_id = $1',
      [projectId],
    );
    const named = domain.rows[0];
    return {
      sites: sites.rows,
      domain: named ? { name: named.name, inService: named.state === 'set' } : null,
      variables: ownVariables(deps, accountId, projectId),
    };
  });
}

/** The versions that answer now, with the tool that serves each and since when (spec 044). */
export async function servedSites(
  deps: Pick<ReleasesDeps, 'db'>,
  accountId: string,
  projectId: string,
): Promise<(OnlineSite & { kind: string; problem: string | null; since: Date })[]> {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<OnlineSite & { kind: string; problem: string | null; since: Date }>(
      `select s.stage, s.address, t.label as account, t.kind, t.problem, max(r.created_at) as since
       from release_sites s join tool_accounts t on t.id = s.tool_id
       join releases r on r.project_id = s.project_id and r.stage = s.stage and r.state = 'live'
       where s.project_id = $1 and s.address is not null
       group by s.stage, s.address, t.label, t.kind, t.problem`,
      [projectId],
    );
    return found.rows;
  });
}

/** Refuses while a release is under way or a domain is being put in service. */
export async function releasesSettled(db: Database, projectId: string): Promise<void> {
  const moving = await withSystem(db, (c) =>
    c.query(
      `select 1 from releases where project_id = $1 and state = any ($2)
       union all select 1 from release_domains where project_id = $1 and state = 'securing' limit 1`,
      [projectId, OPEN],
    ),
  );
  if (moving.rowCount) throw new AppError('release_busy', 409);
}
