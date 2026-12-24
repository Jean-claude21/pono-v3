import type { Measure } from '@pono/contracts';
import { withSystem } from '@pono/platform';
import { accessOf, hostOf, type ToolRow, type ToolsDeps } from './application.ts';
import type { MeasurePeriod, MeasureReading, SiteHost, ToolAccess } from './ports.ts';

export interface DatabaseAccess extends ToolAccess {
  kind: string;
  place: string;
}

/**
 * The account a project's databases live on, found from the project or from one of its databases;
 * null means Pono's own. For the database hosts only, never an answer of the API.
 */
export async function databaseAccess(
  deps: Pick<ToolsDeps, 'db' | 'vault'>,
  of: { projectId: string } | { databaseId: string },
): Promise<DatabaseAccess | null> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<ToolRow & { place: string }>(
      'projectId' in of
        ? `select t.*, u.place from project_tools u join tool_accounts t on t.id = u.tool_id
           where u.category = 'database' and u.project_id = $1`
        : // Half-way to the person's account (spec 030), only the databases already there.
          `select t.*, u.place from (
             select tool_id, place from project_tools where category = 'database' and project_id =
               (select r.project_id from project_resources r where r.external_id = $1
                and r.step in ('database_production', 'database_staging') limit 1)
             union all select tool_id, place from database_moves where $1 = any (moved)
           ) u join tool_accounts t on t.id = u.tool_id limit 1`,
      ['projectId' in of ? of.projectId : of.databaseId],
    );
    return found.rows[0];
  });
  return row ? { ...accessOf(deps, row), kind: row.kind, place: row.place } : null;
}

/** Where a project is released (spec 025). The key never leaves Pono's server. */
export interface ProjectHosting {
  toolId: string;
  kind: string;
  /** The host's name, and the person's own label for the account. */
  name: string;
  label: string;
  place: string;
  placeName: string;
  agentReads: boolean;
  access: ToolAccess;
  sites: SiteHost;
}

/** The hosting account a project chose; null when none, or when its kind makes no site. */
export async function projectHosting(
  deps: Pick<ToolsDeps, 'db' | 'vault' | 'hosts'>,
  projectId: string,
): Promise<ProjectHosting | null> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<ToolRow & { place: string; agent_reads: boolean }>(
      `select t.*, u.place, u.agent_reads from project_tools u
       join tool_accounts t on t.id = u.tool_id
       where u.project_id = $1 and u.category = 'hosting'`,
      [projectId],
    );
    return found.rows[0];
  });
  const host = row && deps.hosts.find((h) => h.id === row.kind);
  if (!row || !host?.sites) return null;
  return {
    toolId: row.id,
    kind: row.kind,
    name: host.name,
    label: row.label,
    place: row.place,
    placeName: row.places.find((p) => p.id === row.place)?.name ?? '',
    agentReads: row.agent_reads,
    access: accessOf(deps, row),
    sites: host.sites,
  };
}

/** Where the person sees the errors of a project at their own tracker; null when none (spec 028b). */
export async function projectTracker(
  deps: Pick<ToolsDeps, 'db' | 'hosts'>,
  projectId: string,
): Promise<{ name: string; page: string } | null> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ kind: string; page: string | null }>(
      `select t.kind, u.page from project_tools u join tool_accounts t on t.id = u.tool_id
       where u.project_id = $1 and u.category = 'errors'`,
      [projectId],
    );
    return found.rows[0];
  });
  return row?.page ? { name: hostOf(deps, row.kind).name, page: row.page } : null;
}

/** What the audience tools Pono knows would measure, each figure with the tools that give it (spec 042). */
export function offeredMeasures(deps: Pick<ToolsDeps, 'hosts'>) {
  const offered = new Map<
    string,
    { measure: ProjectAudience['measures'][number]; tools: string[] }
  >();
  for (const { name, audience } of deps.hosts)
    for (const measure of audience?.measures ?? []) {
      const known = offered.get(measure.key);
      if (known) known.tools.push(name);
      else offered.set(measure.key, { measure, tools: [name] });
    }
  return [...offered.values()];
}

/** The audience tool a project chose, ready to be read (spec 041); null when none. */
export interface ProjectAudience {
  name: string;
  page: string | null;
  /** The account and its site: figures read elsewhere are not those of this project any more. */
  source: string;
  chosenAt: Date;
  measures: readonly Measure[];
  read(now: MeasurePeriod, before: MeasurePeriod): Promise<MeasureReading>;
}

export async function projectAudience(
  deps: Pick<ToolsDeps, 'db' | 'vault' | 'hosts'>,
  projectId: string,
): Promise<ProjectAudience | null> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<
      ToolRow & { place: string; page: string | null; chosen_at: Date; slug: string }
    >(
      `select t.*, u.place, u.page, u.chosen_at, p.slug from project_tools u
       join tool_accounts t on t.id = u.tool_id join projects p on p.id = u.project_id
       where u.project_id = $1 and u.category = 'audience'`,
      [projectId],
    );
    return found.rows[0];
  });
  const host = row && deps.hosts.find((h) => h.id === row.kind);
  if (!row || !host?.audience) return null;
  const { audience } = host;
  return {
    name: host.name,
    page: row.page,
    source: `${row.id} ${row.place}`,
    chosenAt: row.chosen_at,
    measures: audience.measures,
    read: (now, before) =>
      audience.read(accessOf(deps, row), {
        name: `pono-${row.slug}`,
        place: row.place,
        now,
        before,
      }),
  };
}
