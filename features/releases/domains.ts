import type { LiveReleasesResponse } from '@pono/contracts';
import { AppError, withAccount, withSystem } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  begin,
  inOrder,
  journal,
  latest,
  moved,
  siteOf,
  wait,
  type ReleasesDeps,
} from './application.ts';
import {
  cleanDomain,
  namesOf,
  OPEN,
  readRecord,
  recordLabel,
  type DomainRecord,
  type SeenRecord,
} from './domain.ts';
import type { ProjectHosting } from './ports.ts';

interface Person {
  id: string;
  login: string;
}
type Source = 'console' | 'assistant';

interface DomainRow {
  project_id: string;
  account_id: string;
  name: string;
  names: string[];
  zone: string;
  managed_by: string | null;
  records: SeenRecord[];
  state: 'waiting' | 'securing' | 'set';
  problem: string | null;
  host_address: string;
  checked_at: Date | null;
  created_at: Date;
}

/** Pono looks by itself for this long, at the hour; the person can still ask afterwards. */
const PATIENCE_MS = 7 * 24 * 3_600_000;
/** The certificate is asked for this many times, thirty seconds apart, then at the next hour. */
const TRIES = 20;
const PROBLEMS = ['domain_taken', 'domain_later', 'domain_certificate'];

/** The domains that wait, in memory: with none, nothing is looked at and the database sleeps. */
const waiting = new Map<string, number>();
const nextHour = (now = Date.now()) => new Date((Math.floor(now / 3_600_000) + 1) * 3_600_000);

const domainOf = (deps: Pick<ReleasesDeps, 'db'>, projectId: string) =>
  withSystem(deps.db, async (c) => {
    const found = await c.query<DomainRow>('select * from release_domains where project_id = $1', [
      projectId,
    ]);
    return found.rows[0] ?? null;
  });

async function save(deps: ReleasesDeps, row: DomainRow, to: Partial<DomainRow>): Promise<void> {
  Object.assign(row, to);
  await withSystem(deps.db, (c) =>
    c.query(
      `update release_domains set state = $2, problem = $3, records = $4, checked_at = $5
       where project_id = $1`,
      [row.project_id, row.state, row.problem, JSON.stringify(row.records), row.checked_at],
    ),
  );
  moved(row.project_id);
}

/** The domain of a project, as its page and the chat show it. */
export async function projectDomain(
  deps: Pick<ReleasesDeps, 'db'>,
  projectId: string,
): Promise<LiveReleasesResponse['domain']> {
  const row = await domainOf(deps, projectId);
  const last = row && (await latest(deps.db, projectId, 'production'));
  // In service once the version that carries it is there, not when its release starts.
  const coming = row?.state === 'set' && last?.domain === row.name && OPEN.includes(last.state);
  return (
    row && {
      name: row.name,
      state: coming ? 'securing' : row.state,
      problem: row.problem,
      managedBy: row.managed_by,
      records: row.records.map((r) => ({ ...r, label: recordLabel(r.name, row.zone) })),
      checkedAt: row.checked_at?.toISOString() ?? null,
      watched: row.state !== 'set' && Date.now() - +row.created_at < PATIENCE_MS,
    }
  );
}

/** What the project needs to have a domain: a live site, at a host that takes one. */
async function siteFor(deps: ReleasesDeps, projectId: string) {
  const [site, hosting, last] = [
    await siteOf(deps.db, projectId, 'production'),
    await deps.hosting.of(projectId),
    await latest(deps.db, projectId, 'production'),
  ];
  if (!site?.external_id || !site.address || !hosting?.sites.domains || !deps.dns)
    throw new AppError('domain_no_site', 409);
  if (last && OPEN.includes(last.state)) throw new AppError('release_busy', 409);
  return { id: site.external_id, address: site.address, hosting, last };
}

/** The version people see, whose code goes online again at its new address. */
const servedRelease = (deps: ReleasesDeps, projectId: string) =>
  withSystem(deps.db, async (c) => {
    const found = await c.query<{
      commit_sha: string | null;
      spec_ids: string[];
      back_to: string | null;
    }>(
      `select commit_sha, spec_ids, back_to from releases
       where project_id = $1 and stage = 'production' and state = 'live'
       order by created_at desc limit 1`,
      [projectId],
    );
    return found.rows[0] ?? null;
  });

/** The person gives their address (C1, C2, C3); Pono says what to write, and waits for it. */
export async function connectDomain(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  raw: unknown,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  const name = cleanDomain(raw);
  if (!name) throw new AppError('domain_invalid', 422);
  const { id, address, hosting } = await siteFor(deps, project.id);
  const served = await servedRelease(deps, project.id);
  if (!served) throw new AppError('domain_no_site', 409);
  // The shared branch is ahead of what people see: releasing again would bring it back.
  if (served.back_to) throw new AppError('domain_after_back', 409);
  if (await domainOf(deps, project.id)) throw new AppError('domain_exists', 409);
  const host = new URL(address).hostname;
  if (name === host || host.endsWith(`.${name}`)) throw new AppError('domain_invalid', 422);
  const zone = await deps.dns!.zone(name);
  if (!zone) throw new AppError('domain_unknown', 422);
  const names = namesOf(name, zone);
  const records = await hosting.sites
    .domains!.records(hosting.access, id, {
      names,
      zone,
      addresses: (await deps.dns!.read(host)).a,
    })
    .catch((error: unknown): never => {
      deps.onFailure?.('domain_records', error);
      throw new AppError('domain_failed', 502);
    });
  if (!records.length) throw new AppError('domain_failed', 502);
  const managedBy = (await deps.dns!.servers(zone))[0]?.split('.').slice(-2).join('.') ?? null;
  const kept = await withAccount(deps.db, person.id, (c) =>
    c.query(
      `insert into release_domains
         (project_id, account_id, name, names, zone, managed_by, records, host_address)
       values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing`,
      [
        project.id,
        person.id,
        name,
        JSON.stringify(names),
        zone,
        managedBy,
        JSON.stringify(records.map((r): SeenRecord => ({ ...r, state: 'missing', seen: [] }))),
        address,
      ],
    ),
  );
  if (!kept.rowCount) throw new AppError('domain_used', 409);
  await journal(
    deps,
    { account_id: person.id, project_id: project.id, stage: 'production' },
    person.login,
    'release.domain_asked',
    { domain: name },
  );
  await look(deps, project.id);
}

/** Looks now, on the person's click. */
export async function checkDomain(
  deps: ReleasesDeps,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (!(await domainOf(deps, project.id))) throw new AppError('not_found', 404);
  await siteFor(deps, project.id);
  await look(deps, project.id);
}

const see = async (deps: ReleasesDeps, record: DomainRecord, zone: string): Promise<SeenRecord> =>
  readRecord(
    record,
    await deps.dns!.read(record.name, zone),
    record.type === 'CNAME' ? (await deps.dns!.read(record.value)).a : [],
  );

/** Reads the records; when all are right, and only then, the host is told, once (C4, C5). */
async function look(deps: ReleasesDeps, projectId: string): Promise<void> {
  const go = await inOrder(projectId, async () => {
    const row = await domainOf(deps, projectId);
    if (row?.state !== 'waiting') {
      if (row?.state !== 'securing') waiting.delete(projectId);
      return null;
    }
    waiting.set(projectId, +row.created_at);
    deps.wakeAt?.(nextHour());
    const records = await Promise.all(row.records.map((r) => see(deps, r, row.zone)));
    const right = records.every((r) => r.state === 'ok');
    await save(deps, row, {
      records,
      checked_at: new Date(),
      problem: right ? row.problem : null,
      state: right ? 'securing' : 'waiting',
    });
    return right ? row : null;
  });
  if (go)
    void secure(deps, go).catch(async (error) => {
      deps.onFailure?.('domain_secure', error);
      await save(deps, go, { state: 'waiting', problem: 'domain_failed' }).catch(() => undefined);
    });
}

const problemOf = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return PROBLEMS.find((p) => p === code) ?? 'domain_failed';
};

/** The host takes the name, then its certificate; then the site is released at its new address. */
async function secure(deps: ReleasesDeps, row: DomainRow): Promise<void> {
  const site = await siteOf(deps.db, row.project_id, 'production');
  const hosting = await deps.hosting.of(row.project_id);
  if (!site?.external_id || !hosting?.sites.domains) return;
  try {
    await hosting.sites.domains.set(hosting.access, site.external_id, {
      names: row.names,
      address: row.host_address,
    });
  } catch (error) {
    deps.onFailure?.('domain_set', error);
    return save(deps, row, { state: 'waiting', problem: problemOf(error) });
  }
  if (!(await certified(deps, row, hosting, site.external_id)))
    return save(deps, row, { state: 'waiting', problem: 'domain_certificate' });
  // A release under way was built with the former address: the new one comes after it.
  for (let i = 0; i < 90; i += 1) {
    const last = await latest(deps.db, row.project_id, 'production');
    if (!last || !OPEN.includes(last.state)) break;
    await wait(deps, 20_000);
  }
  await inOrder(row.project_id, async () => {
    // Removed meanwhile, or the site taken down.
    if (!(await domainOf(deps, row.project_id))) return;
    await release(deps, row, hosting, `https://${row.name}`, 'pono', 'assistant');
    waiting.delete(row.project_id);
    await save(deps, row, { state: 'set', problem: null });
  });
}

async function certified(
  deps: ReleasesDeps,
  row: DomainRow,
  hosting: ProjectHosting,
  siteId: string,
): Promise<boolean> {
  for (let i = 0; i < TRIES; i += 1) {
    if (i) await wait(deps, 30_000);
    if (!(await domainOf(deps, row.project_id))) return false;
    if (await hosting.sites.domains!.secure(hosting.access, siteId, row.names).catch(() => false))
      return true;
  }
  return false;
}

/** The same version at another address (C6): neither the code nor the database moves. */
async function release(
  deps: ReleasesDeps,
  row: Pick<DomainRow, 'project_id' | 'account_id'>,
  hosting: ProjectHosting,
  address: string,
  actor: string,
  source: Source,
): Promise<void> {
  const served = await servedRelease(deps, row.project_id);
  const slug = await withSystem(deps.db, async (c) => {
    await c.query(
      "update release_sites set address = $2 where project_id = $1 and stage = 'production'",
      [row.project_id, address],
    );
    const found = await c.query<{ slug: string }>('select slug from projects where id = $1', [
      row.project_id,
    ]);
    return found.rows[0]?.slug;
  });
  // After going back, the branch is ahead of what people see: the next release takes the address.
  if (!served || served.back_to || !slug) return;
  await begin(
    deps,
    { id: row.project_id, accountId: row.account_id, slug },
    hosting,
    source,
    actor,
    'production',
    { wanted: served.commit_sha ?? '', specs: served.spec_ids, domain: new URL(address).hostname },
  );
}

/** The person takes their domain back; the host's address is the site's again (C11). */
export async function removeDomain(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  source: Source,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (!(await domainOf(deps, project.id))) throw new AppError('not_found', 404);
  const { id, address, hosting } = await siteFor(deps, project.id);
  await inOrder(project.id, async () => {
    const row = await domainOf(deps, project.id);
    if (!row) return;
    await hosting.sites
      .domains!.clear(hosting.access, id, { address: row.host_address })
      .catch((error: unknown): never => {
        deps.onFailure?.('domain_clear', error);
        throw new AppError(problemOf(error), 409);
      });
    await withAccount(deps.db, person.id, (c) =>
      c.query('delete from release_domains where project_id = $1', [project.id]),
    );
    waiting.delete(project.id);
    if (address !== row.host_address)
      await release(deps, row, hosting, row.host_address, person.login, source);
    await journal(
      deps,
      { account_id: person.id, project_id: project.id, stage: 'production' },
      person.login,
      'release.domain_removed',
      { domain: row.name },
    );
  });
  moved(project.id);
}

/** At the hour: the domains that wait, and only them (C8). The next hour, or null when none. */
export async function lookAtDomains(deps: ReleasesDeps): Promise<Date | null> {
  for (const [projectId, since] of [...waiting]) {
    if (Date.now() - since > PATIENCE_MS) {
      waiting.delete(projectId);
      moved(projectId);
      continue;
    }
    const last = await latest(deps.db, projectId, 'production');
    if (last && OPEN.includes(last.state)) continue;
    await look(deps, projectId).catch((error) => deps.onFailure?.('domain_look', error));
  }
  return waiting.size ? nextHour() : null;
}

/** What waited, or was being secured, when Pono stopped (C9); read once, at the start. */
export async function resumeDomains(deps: ReleasesDeps): Promise<number> {
  const rows = await withSystem(deps.db, async (c) => {
    const found = await c.query<DomainRow>("select * from release_domains where state <> 'set'");
    return found.rows;
  });
  for (const row of rows) {
    if (Date.now() - +row.created_at < PATIENCE_MS) waiting.set(row.project_id, +row.created_at);
    if (row.state === 'securing')
      void secure(deps, row).catch((error) => deps.onFailure?.('domain_secure', error));
  }
  if (waiting.size) deps.wakeAt?.(nextHour());
  return rows.length;
}
