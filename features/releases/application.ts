import { randomBytes } from 'node:crypto';
import type { Measure, ProjectReleasesResponse } from '@pono/contracts';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type PublicDns,
  type Vault,
} from '@pono/platform';
import { databaseContext, findProject } from '@pono/projects';
import type { DeployState } from '@pono/tools';
import {
  cleanDetail,
  fixRequest,
  GIVE_UP_MS,
  missingFor,
  nextLook,
  OPEN,
  prepareRequest,
  siteAddress,
  siteName,
  type ReleaseSource,
  type ReleaseState,
  type Stage,
} from './domain.ts';
import type {
  AskSpec,
  Hostings,
  ProjectHosting,
  ReleasesCode,
  ReleasesDatabases,
} from './ports.ts';

export interface ReleasesDeps {
  db: Database;
  vault: Vault;
  publicUrl: string;
  hosting: Hostings;
  code: ReleasesCode;
  /** The application's secrets of one stage (spec 021): neither release gets the other's. */
  secrets: (accountId: string, projectId: string, stage: Stage) => Promise<Record<string, string>>;
  /** The names of the production secrets given or changed after a date. */
  changedKeys?: (accountId: string, projectId: string, since: Date) => Promise<string[]>;
  databases: ReleasesDatabases;
  /** What the DNS says of the person's own domain (spec 029). */
  dns?: PublicDns;
  /** Asks for `lookAtDomains` at that hour. */
  wakeAt?: (at: Date) => void;
  ask: AskSpec;
  /** The status of a public page, not following a redirect; throws when nothing answers. */
  visit: (address: string) => Promise<number>;
  capture?: ((address: string) => Promise<{ bytes: Buffer; mime: string } | null>) | undefined;
  /** A release failed: it waits for the person. Never awaited long. */
  onFailed?: (event: { accountId: string; releaseId: string }) => Promise<unknown>;
  /** A version answers at its address (spec 047): its tools may have to know. */
  onLive?: (event: { accountId: string; projectId: string; stage: Stage }) => Promise<unknown>;
  /** What the test release holds, when the project asks for it (spec 051); null: nothing to say. */
  load?: (projectId: string) => Promise<{ held: number; wanted: number } | null>;
  /** What watches the release everyone sees (spec 028). */
  watch?: {
    /** The variables by which the live site tells its errors; never given to the test release. */
    variables(accountId: string, projectId: string): Record<string, string>;
    online(site: {
      projectId: string;
      accountId: string;
      address: string;
      specIds: readonly string[];
    }): Promise<unknown>;
    gone(projectId: string): void;
  };
  onFailure?: (code: string, error: unknown) => void;
  pause?: (ms: number) => Promise<void>;
}

interface Person {
  id: string;
  login: string;
}

/** A capture of the last releases only. */
const IMAGES_KEPT = 10;
const LISTED = 20;

export interface SiteRow {
  stage: Stage;
  project_id: string;
  account_id: string;
  tool_id: string;
  key_id: string | null;
  key_public: string | null;
  code_key_id: string | null;
  external_id: string | null;
  address: string | null;
  notice_sealed: string | null;
  names: string[];
  prepare_spec: string | null;
  snapshot_id: string | null;
  snapshot_at: Date | null;
  snapshot_release: string | null;
  kept_branch: string | null;
}

export interface ReleaseRow {
  stage: Stage;
  id: string;
  project_id: string;
  account_id: string;
  state: ReleaseState;
  deploy_id: string | null;
  commit_sha: string | null;
  spec_ids: string[];
  source: ReleaseSource;
  failure: string | null;
  detail: string | null;
  fix_spec: string | null;
  pictured: boolean;
  created_at: Date;
  ended_at: Date | null;
  wanted: string | null;
  back_to: string | null;
  undone: string | null;
  breaking: boolean;
  restored_at: Date | null;
  /** Only the address changed: this one. */
  domain: string | null;
}

const RELEASE = `id, project_id, account_id, state, deploy_id, commit_sha, spec_ids, source, failure,
  detail, fix_spec, image is not null as pictured, created_at, ended_at,
  stage, wanted, back_to, undone, breaking, restored_at, domain`;

const noticeContext = (projectId: string, stage: Stage) => `release-notice:${projectId}:${stage}`;
export const wait = (deps: ReleasesDeps, ms: number) =>
  deps.pause ? deps.pause(ms) : new Promise<void>((r) => setTimeout(r, ms).unref());

/* ---- who looks at a project's releases: told in memory, the page reads again (C9) ---- */

const listeners = new Map<string, Set<() => void>>();
export function followReleases(projectId: string, tell: () => void): () => void {
  const own = listeners.get(projectId) ?? new Set();
  listeners.set(projectId, own.add(tell));
  return () => {
    own.delete(tell);
    if (!own.size) listeners.delete(projectId);
  };
}
export const moved = (projectId: string) => listeners.get(projectId)?.forEach((tell) => tell());

/* ---- one thing at a time per project: a site is never made twice (C5) ---- */

const queues = new Map<string, Promise<unknown>>();
export function inOrder<T>(projectId: string, act: () => Promise<T>): Promise<T> {
  const before = queues.get(projectId) ?? Promise.resolve();
  const next = before.catch(() => undefined).then(act);
  queues.set(projectId, next);
  void next
    .catch(() => undefined)
    .then(() => {
      if (queues.get(projectId) === next) queues.delete(projectId);
    });
  return next;
}

const codeOf = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && /^(tool|site|code_host|release)_[a-z_]+$/.test(code)
    ? code
    : 'release_failed';
};

export async function siteOf(
  db: Database,
  projectId: string,
  stage: Stage = 'staging',
): Promise<SiteRow | null> {
  return withSystem(db, async (c) => {
    const found = await c.query<SiteRow>(
      'select * from release_sites where project_id = $1 and stage = $2',
      [projectId, stage],
    );
    return found.rows[0] ?? null;
  });
}

const keep = (
  db: Database,
  { project_id, stage }: Pick<ReleaseRow, 'project_id' | 'stage'>,
  column: string,
  value: string | null,
) =>
  withSystem(db, (c) =>
    c.query(`update release_sites set ${column} = $3 where project_id = $1 and stage = $2`, [
      project_id,
      stage,
      value,
    ]),
  );

async function releaseRow(db: Database, id: string): Promise<ReleaseRow | null> {
  return withSystem(db, async (c) => {
    const found = await c.query<ReleaseRow>(`select ${RELEASE} from releases where id = $1`, [id]);
    return found.rows[0] ?? null;
  });
}

/** Moves a release from one of these states; false when it had already moved. */
async function move(
  deps: ReleasesDeps,
  row: { id: string; project_id: string },
  from: readonly ReleaseState[],
  to: ReleaseState,
  more: { deploy?: string; commit?: string | null; failure?: string; detail?: string | null } = {},
): Promise<boolean> {
  const done = await withSystem(deps.db, async (c) => {
    const updated = await c.query(
      `update releases set state = $3, deploy_id = coalesce($4, deploy_id),
         commit_sha = coalesce($5, commit_sha), failure = $6, detail = $7,
         ended_at = case when $3 = any ($8) then null else now() end
       where id = $1 and state = any ($2)`,
      [
        row.id,
        from,
        to,
        more.deploy ?? null,
        more.commit ?? null,
        more.failure ?? null,
        more.detail ?? null,
        OPEN,
      ],
    );
    return updated.rowCount === 1;
  });
  if (done) moved(row.project_id);
  return done;
}

async function fail(deps: ReleasesDeps, row: ReleaseRow, failure: string, detail: string | null) {
  if (!(await move(deps, row, OPEN, 'failed', { failure, detail }))) return;
  await journal(deps, row, 'pono', 'release.failed', { code: failure });
  await deps
    .onFailed?.({ accountId: row.account_id, releaseId: row.id })
    .catch((error) => deps.onFailure?.('release_notice', error));
}

export async function journal(
  deps: ReleasesDeps,
  row: { account_id: string; project_id: string; stage: Stage },
  actor: string,
  kind: string,
  data: Record<string, unknown> = {},
) {
  await withSystem(deps.db, async (c) => {
    const found = await c.query<{ slug: string }>('select slug from projects where id = $1', [
      row.project_id,
    ]);
    await recordJournal(c, {
      accountId: row.account_id,
      actor,
      kind,
      subject: found.rows[0]?.slug ?? '',
      data: { stage: row.stage, ...data },
    });
  });
}

/* ---- starting ---- */

/** The address of the stage's database and the project's names, for the site's variables. */
export async function projectFacts(
  deps: Pick<ReleasesDeps, 'db' | 'vault'>,
  projectId: string,
  stage: Stage,
) {
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{
      slug: string;
      repository: string | null;
      database: string | null;
      database_id: string | null;
    }>(
      `select p.slug,
         (select external_id from project_resources where project_id = p.id and step = 'repository')
           as repository,
         (select sealed from project_resources where project_id = p.id and step = $2) as database,
         (select external_id from project_resources where project_id = p.id and step = $2)
           as database_id
       from projects p where p.id = $1`,
      [projectId, `database_${stage}`],
    );
    const row = found.rows[0];
    if (!row?.repository) throw new AppError('release_no_repository', 409);
    return {
      slug: row.slug,
      repository: row.repository,
      database: row.database
        ? deps.vault.open(row.database, databaseContext(projectId, `database_${stage}`))
        : null,
      databaseId: row.database_id,
    };
  });
}

/** The variables Pono adds by itself: never a key of the person's. */
export const ownVariables = (
  deps: Pick<ReleasesDeps, 'watch'>,
  accountId: string,
  projectId: string,
): string[] => [
  'DATABASE_URL',
  'APP_URL',
  'APP_STAGE',
  ...Object.keys(deps.watch?.variables(accountId, projectId) ?? {}),
];

async function variablesOf(
  deps: ReleasesDeps,
  site: Pick<SiteRow, 'account_id' | 'project_id' | 'stage'>,
  facts: { database: string | null },
  address: string,
): Promise<Record<string, string>> {
  return {
    ...(await deps.secrets(site.account_id, site.project_id, site.stage)),
    ...(facts.database ? { DATABASE_URL: facts.database } : {}),
    APP_URL: address,
    APP_STAGE: site.stage,
    ...(site.stage === 'production' ? deps.watch?.variables(site.account_id, site.project_id) : {}),
  };
}

/** Records a release and replaces the one still under way (C3); the work itself goes on apart. */
export async function begin(
  deps: ReleasesDeps,
  project: { id: string; accountId: string; slug: string },
  hosting: ProjectHosting,
  source: ReleaseSource,
  actor: string,
  stage: Stage = 'staging',
  more: {
    wanted?: string;
    back?: { to: string; undone: string };
    specs?: string[];
    accepted?: string[];
    domain?: string;
  } = {},
): Promise<string> {
  const id = await withSystem(deps.db, async (c) => {
    await c.query('select 1 from projects where id = $1 for update', [project.id]);
    await c.query(
      `insert into release_sites (project_id, account_id, stage, tool_id) values ($1, $2, $3, $4)
       on conflict (project_id, stage) do update
         set tool_id = case when release_sites.key_id is null then excluded.tool_id
                            else release_sites.tool_id end`,
      [project.id, project.accountId, stage, hosting.toolId],
    );
    await c.query(
      `update releases set state = 'replaced', ended_at = now()
       where project_id = $1 and stage = $2 and state = any ($3)`,
      [project.id, stage, OPEN],
    );
    const made = await c.query<{ id: string }>(
      `insert into releases (project_id, account_id, stage, source, wanted, back_to, undone, breaking, domain, spec_ids)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, coalesce($10::uuid[],
         (select array_agg(s.id order by s.number) from specs s
          where s.project_id = $1 and s.state = 'on_staging'), '{}'))
       returning id`,
      [
        project.id,
        project.accountId,
        stage,
        source,
        more.wanted ?? null,
        more.back?.to ?? null,
        more.back?.undone ?? null,
        more.accepted?.includes('migrations') ?? false,
        more.domain ?? null,
        more.specs ?? null,
      ],
    );
    await recordJournal(c, {
      accountId: project.accountId,
      actor,
      kind: more.back ? 'release.back' : 'release.started',
      subject: project.slug,
      data: { stage, source, ...(more.accepted?.length ? { accepted: more.accepted } : {}) },
    });
    return made.rows[0]!.id;
  });
  moved(project.id);
  void inOrder(project.id, () => run(deps, id)).catch((error) =>
    deps.onFailure?.('release_run', error),
  );
  return id;
}

/** Makes what the host still lacks, writes the variables, and asks for the build. */
async function run(deps: ReleasesDeps, id: string): Promise<void> {
  const row = await releaseRow(deps.db, id);
  if (row?.state !== 'starting') return;
  let secrets: string[] = [];
  try {
    const hosting = await deps.hosting.of(row.project_id);
    if (!hosting) throw new AppError('release_no_hosting', 409);
    const facts = await projectFacts(deps, row.project_id, row.stage);
    if (row.back_to) return await serveAgain(deps, row, hosting);
    if (row.stage === 'production' && !row.domain) await promote(deps, row, facts);
    const site = await siteReady(deps, row, hosting, facts);
    const values = await variablesOf(deps, row, facts, site.address);
    secrets = Object.values(values).filter((v) => v !== site.address);
    // Remembered before they are written: a name is never left behind at the host.
    const names = Object.keys(values);
    const gone = site.names.filter((name) => !names.includes(name));
    await keep(deps.db, row, 'names', JSON.stringify([...new Set([...site.names, ...names])]));
    await hosting.sites.variables(hosting.access, site.id, values, gone);
    await keep(deps.db, row, 'names', JSON.stringify(names));
    const deploy = await hosting.sites.deploy(hosting.access, site.id, {
      keyId: site.keyId,
      repository: { ...deps.code.source(facts.repository), branch: branchOf(row.stage) },
    });
    if (await move(deps, row, ['starting'], 'building', { deploy }))
      follow(deps, { ...row, state: 'building', deploy_id: deploy }, hosting, site.id);
  } catch (error) {
    // The tool's own refusals are not incidents of Pono's.
    const code = codeOf(error);
    if (!code.startsWith('tool_')) deps.onFailure?.('release_start', error);
    await fail(
      deps,
      row,
      code,
      code === 'release_failed' ? null : cleanDetail(messageOf(error), secrets),
    );
  }
}

const branchOf = (stage: Stage) => (stage === 'production' ? 'main' : 'staging');

/** Before the code moves: a copy of the database, then the exact commit goes to main (C1, C5). */
async function promote(
  deps: ReleasesDeps,
  row: ReleaseRow,
  facts: { repository: string; databaseId: string | null },
): Promise<void> {
  const site = (await siteOf(deps.db, row.project_id, row.stage))!;
  if (facts.databaseId && site.snapshot_release !== row.id) {
    const copy = await deps.databases.take(facts.databaseId, row.id.slice(0, 8));
    await withSystem(deps.db, (c) =>
      c.query(
        `update release_sites set snapshot_id = $2, snapshot_at = $3, snapshot_release = $4
         where project_id = $1 and stage = 'production'`,
        [row.project_id, copy.id, copy.at, row.id],
      ),
    );
  }
  // What an earlier restoration replaced has been kept until this release.
  if (facts.databaseId && site.kept_branch) {
    await deps.databases.forget(facts.databaseId, site.kept_branch);
    await keep(deps.db, row, 'kept_branch', null);
  }
  const specs = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ number: string; title: string }>(
      'select number, title from specs where id = any ($1) order by number',
      [row.spec_ids],
    );
    return found.rows;
  });
  await deps.code.promote(facts.repository, {
    commit: row.wanted!,
    title: 'Release to production',
    body: specs.map((s) => `- ${s.number} ${s.title}`).join('\n') || 'First release.',
  });
}

/** The host serves the build it kept: no code moves, the database is not touched (C7). */
async function serveAgain(deps: ReleasesDeps, row: ReleaseRow, hosting: ProjectHosting) {
  const target = await releaseRow(deps.db, row.back_to!);
  const site = await siteOf(deps.db, row.project_id, row.stage);
  if (!target?.deploy_id || !site?.external_id) throw new AppError('release_no_earlier', 409);
  const deploy = await hosting.sites.back(hosting.access, site.external_id, {
    deploy: target.deploy_id,
    commit: target.commit_sha,
  });
  if (await move(deps, row, ['starting'], 'building', { deploy, commit: target.commit_sha }))
    follow(deps, { ...row, state: 'building', deploy_id: deploy }, hosting, site.external_id);
}

const messageOf = (error: unknown) =>
  error instanceof Error && !(error instanceof AppError) ? error.message : null;

/** A host only calls an address it can reach: a Pono on this machine asks instead. */
const callsBack = (deps: ReleasesDeps, hosting: ProjectHosting) =>
  Boolean(hosting.sites.notices) && deps.publicUrl.startsWith('https://');

async function siteReady(
  deps: ReleasesDeps,
  row: ReleaseRow,
  hosting: ProjectHosting,
  facts: { slug: string; repository: string },
): Promise<{ id: string; address: string; keyId: string; names: string[] }> {
  const site = (await siteOf(deps.db, row.project_id, row.stage))!;
  const { access, sites } = hosting;
  const save = (column: string, value: string) => keep(deps.db, row, column, value);
  const name = siteName(facts.slug, row.stage, row.project_id.slice(0, 6));
  let keyId = site.key_id;
  let publicKey = site.key_public;
  if (!keyId || !publicKey) {
    const made = await sites.key(access, name);
    await save('key_public', made.publicKey);
    await save('key_id', made.id);
    keyId = made.id;
    publicKey = made.publicKey;
  }
  if (!site.code_key_id)
    await save(
      'code_key_id',
      await deps.code.addReadKey(
        facts.repository,
        `Pono · ${hosting.name} · ${row.stage === 'staging' ? 'test' : 'live'}`,
        publicKey,
      ),
    );
  let id = site.external_id;
  let address = site.address;
  if (!id || !address) {
    const made = await sites.create(access, {
      name,
      place: hosting.place,
      keyId,
      repository: { ...deps.code.source(facts.repository), branch: branchOf(row.stage) },
    });
    // Kept first, whatever its address: what exists can be removed.
    await save('external_id', made.id);
    const open = siteAddress(made.address);
    if (!open) throw new AppError('site_address_insecure', 409);
    await save('address', open);
    id = made.id;
    address = open;
  }
  if (sites.notices && callsBack(deps, hosting) && !site.notice_sealed) {
    const secret = randomBytes(32).toString('base64url');
    await sites.notices.ask(access, id, {
      url: `${deps.publicUrl.replace(/\/$/, '')}/webhooks/hosting/${row.project_id}/${row.stage}`,
      secret,
    });
    await save('notice_sealed', deps.vault.seal(secret, noticeContext(row.project_id, row.stage)));
  }
  return { id, address, keyId, names: site.names };
}

/* ---- the end of a deployment ---- */

/** Asks the host only, from memory, until it is over (C9); a notice may conclude before. */
function follow(deps: ReleasesDeps, row: ReleaseRow, hosting: ProjectHosting, siteId: string) {
  const began = Date.now();
  let over = false;
  const stop = followReleases(row.project_id, () => {
    void releaseRow(deps.db, row.id).then(
      (now) => {
        if (now?.state !== 'building') over = true;
      },
      () => undefined,
    );
  });
  const loop = async () => {
    let waited = 0;
    while (!over && waited < GIVE_UP_MS) {
      const next = nextLook(waited, callsBack(deps, hosting));
      await wait(deps, next);
      waited = deps.pause ? waited + next : Date.now() - began;
      if (over) return;
      // A silent minute at the host is not a failure: asked again until the limit.
      const said = await hosting.sites
        .state(hosting.access, siteId, row.deploy_id!)
        .catch(() => null);
      if (said && said.state !== 'building') return conclude(deps, row, said);
    }
    if (!over) await fail(deps, row, 'release_timeout', null);
  };
  void loop()
    .catch((error) => deps.onFailure?.('release_follow', error))
    .finally(stop);
}

/** Reads the state of what is under way; for a notice, a look at the page, or a restart. */
async function settle(deps: ReleasesDeps, projectId: string): Promise<void> {
  const rows = await withSystem(deps.db, async (c) => {
    const found = await c.query<ReleaseRow>(
      `select ${RELEASE} from releases where project_id = $1 and state = 'building'`,
      [projectId],
    );
    return found.rows;
  });
  const hosting = rows.length ? await deps.hosting.of(projectId) : null;
  if (!hosting) return;
  for (const row of rows) {
    const site = await siteOf(deps.db, projectId, row.stage);
    if (!row.deploy_id || !site?.external_id) continue;
    const said = await hosting.sites.state(hosting.access, site.external_id, row.deploy_id);
    if (said.state !== 'building') await conclude(deps, row, said);
  }
}

/** The host is done: a page must answer before the release is said live (C1, C4). */
async function conclude(deps: ReleasesDeps, row: ReleaseRow, said: DeployState): Promise<void> {
  const site = await siteOf(deps.db, row.project_id, row.stage);
  if (!site?.address) return;
  if (said.state === 'failed') {
    const facts = await projectFacts(deps, row.project_id, row.stage);
    const values = await variablesOf(deps, site, facts, site.address);
    const secrets = Object.values(values).filter((v) => v !== site.address);
    return fail(deps, row, 'release_build', cleanDetail(said.reason, secrets));
  }
  // Only one of the notice, the follower and the page goes on.
  if (!(await move(deps, row, ['building'], 'checking', { commit: said.commit }))) return;
  await check(deps, row, site.address);
}

async function check(deps: ReleasesDeps, row: ReleaseRow, address: string): Promise<void> {
  let last: number | null = null;
  // A new address takes a moment: its certificate, its first start.
  for (let i = 0; i < 12; i += 1) {
    if (i) await wait(deps, 10_000);
    last = await deps.visit(address).catch(() => null);
    if (last !== null && last < 400) break;
  }
  if (last === null || last >= 400)
    return fail(deps, row, 'release_no_answer', last === null ? null : `HTTP ${last}`);
  const image = await deps.capture?.(address).catch(() => null);
  if (image)
    await withSystem(deps.db, async (c) => {
      await c.query('update releases set image = $2, image_mime = $3 where id = $1', [
        row.id,
        image.bytes,
        image.mime,
      ]);
      await c.query(
        `update releases set image = null, image_mime = null where image is not null and id in
           (select id from releases where project_id = $1 and stage = $2 and image is not null
            order by created_at desc offset $3)`,
        [row.project_id, row.stage, IMAGES_KEPT],
      );
    });
  if (!(await move(deps, row, ['checking'], 'live'))) return;
  await journal(deps, row, 'pono', 'release.live');
  await deps
    .onLive?.({ accountId: row.account_id, projectId: row.project_id, stage: row.stage })
    .catch((error: unknown) => deps.onFailure?.('release_told', error));
  if (row.stage === 'production')
    await deps.watch
      ?.online({
        projectId: row.project_id,
        accountId: row.account_id,
        address,
        specIds: row.spec_ids,
      })
      .catch((error: unknown) => deps.onFailure?.('release_watch', error));
}

/** The host's signed notice (C8): it says nothing by itself, it makes Pono read the state. */
export async function noticeReceived(
  deps: ReleasesDeps,
  projectId: string,
  stage: Stage,
  body: string,
  headers: Headers,
): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/.test(projectId)) return false;
  const site = await siteOf(deps.db, projectId, stage);
  const hosting = site?.notice_sealed ? await deps.hosting.of(projectId) : null;
  if (!site?.notice_sealed || !hosting?.sites.notices) return false;
  const secret = deps.vault.open(site.notice_sealed, noticeContext(projectId, stage));
  if (!hosting.sites.notices.genuine(body, headers, secret)) return false;
  // Answered at once: opening the page may take a minute.
  void settle(deps, projectId).catch((error) => deps.onFailure?.('release_settle', error));
  return true;
}

/** What was under way when Pono stopped goes on, once, at the start. */
export async function resumeReleases(deps: ReleasesDeps): Promise<number> {
  const rows = await withSystem(deps.db, async (c) => {
    const found = await c.query<ReleaseRow>(
      `select ${RELEASE} from releases where state = any ($1)`,
      [OPEN],
    );
    return found.rows;
  });
  for (const row of rows) {
    const go = async () => {
      if (row.state === 'starting') return inOrder(row.project_id, () => run(deps, row.id));
      const [site, hosting] = [
        await siteOf(deps.db, row.project_id, row.stage),
        await deps.hosting.of(row.project_id),
      ];
      if (!site?.external_id || !site.address || !hosting)
        return fail(deps, row, 'release_no_hosting', null);
      if (row.state === 'checking') return check(deps, row, site.address);
      await settle(deps, row.project_id).catch(() => undefined);
      follow(deps, row, hosting, site.external_id);
    };
    void go().catch((error) => deps.onFailure?.('release_resume', error));
  }
  return rows.length;
}

/* ---- what the person does ---- */

/** Releases the staging branch as it is now, on the person's word (C1). */
export async function publish(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  source: 'console' | 'assistant',
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (project.state !== 'ready') throw new AppError('project_not_ready', 409);
  const hosting = await deps.hosting.of(project.id);
  if (!hosting) throw new AppError('release_no_hosting', 409);
  const missing = missingFor(hosting.sites.needs, (await deps.code.paths(project.id)) ?? []);
  if (missing.length) throw new AppError('release_not_prepared', 409);
  await begin(
    deps,
    { id: project.id, accountId: person.id, slug: project.slug },
    hosting,
    source,
    person.login,
  );
}

/** A spec reached staging: the test release follows by itself, once it exists (C2). */
export async function specAccepted(deps: ReleasesDeps, projectId: string): Promise<void> {
  const site = await siteOf(deps.db, projectId);
  if (!site?.external_id) return;
  const hosting = await deps.hosting.of(projectId);
  if (!hosting) return;
  const slug = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ slug: string }>('select slug from projects where id = $1', [
      projectId,
    ]);
    return found.rows[0]?.slug;
  });
  if (slug)
    await begin(deps, { id: projectId, accountId: site.account_id, slug }, hosting, 'spec', 'pono');
}

const openSpec = (db: Database, id: string | null) =>
  id
    ? withSystem(db, async (c) => {
        const found = await c.query(
          "select 1 from specs where id = $1 and state not in ('on_staging', 'abandoned')",
          [id],
        );
        return found.rowCount === 1;
      })
    : Promise.resolve(false);

/** The spec that adds the files the host reads; asked twice, the same one (C10). */
export async function askToPrepare(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  lang: 'fr' | 'en',
  source: 'console' | 'assistant',
): Promise<{ spec: string }> {
  const project = await findProject(deps.db, person.id, slug);
  return inOrder(project.id, async () => {
    const hosting = await deps.hosting.of(project.id);
    if (!hosting) throw new AppError('release_no_hosting', 409);
    const site = await siteOf(deps.db, project.id);
    if (await openSpec(deps.db, site?.prepare_spec ?? null)) return { spec: site!.prepare_spec! };
    const missing = missingFor(hosting.sites.needs, (await deps.code.paths(project.id)) ?? []);
    if (!missing.length) throw new AppError('release_prepared', 409);
    const spec = await deps.ask(person, slug, prepareRequest(hosting.name, missing, lang), source);
    await withSystem(deps.db, (c) =>
      c.query(
        `insert into release_sites (project_id, account_id, stage, tool_id, prepare_spec)
         values ($1, $2, $3, $4, $5)
         on conflict (project_id, stage) do update set prepare_spec = excluded.prepare_spec`,
        [project.id, person.id, 'staging', hosting.toolId, spec.id],
      ),
    );
    moved(project.id);
    return { spec: spec.id };
  });
}

/** The spec that repairs a failed release; asked twice, the same one. */
export async function askForFix(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  lang: 'fr' | 'en',
  source: 'console' | 'assistant',
  stage: Stage = 'staging',
): Promise<{ spec: string }> {
  const project = await findProject(deps.db, person.id, slug);
  return inOrder(project.id, async () => {
    const last = await latest(deps.db, project.id, stage);
    if (last?.state !== 'failed') throw new AppError('release_not_failed', 409);
    if (await openSpec(deps.db, last.fix_spec)) return { spec: last.fix_spec! };
    const hosting = await deps.hosting.of(project.id);
    if (!hosting) throw new AppError('release_no_hosting', 409);
    const spec = await deps.ask(
      person,
      slug,
      fixRequest(hosting.name, last.failure ?? '', last.detail, lang, stage),
      source,
    );
    await withSystem(deps.db, (c) =>
      c.query('update releases set fix_spec = $2 where id = $1', [last.id, spec.id]),
    );
    moved(project.id);
    return { spec: spec.id };
  });
}

export const latest = (db: Database, projectId: string, stage: Stage) =>
  withSystem(db, async (c) => {
    const found = await c.query<ReleaseRow>(
      `select ${RELEASE} from releases where project_id = $1 and stage = $2
       order by created_at desc limit 1`,
      [projectId, stage],
    );
    return found.rows[0] ?? null;
  });

/** The failed releases that still wait for the person's word: the last of a project, not in repair. */
export async function failedReleases(deps: Pick<ReleasesDeps, 'db'>, accountId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{
      id: string;
      slug: string;
      name: string;
      address: string | null;
      ended_at: Date;
    }>(
      `select r.id, p.slug, p.name, s.address, r.ended_at from projects p
       cross join (values ('staging'), ('production')) g (stage)
       join lateral (select * from releases where project_id = p.id and stage = g.stage
         order by created_at desc limit 1) r on r.state = 'failed'
       left join release_sites s on s.project_id = p.id and s.stage = g.stage
       where p.account_id = $1 and not exists (select 1 from specs
         where id = r.fix_spec and state not in ('on_staging', 'abandoned'))`,
      [accountId],
    );
    return found.rows.map((r) => ({
      releaseId: r.id,
      project: { slug: r.slug, name: r.name },
      address: r.address,
      since: r.ended_at,
    }));
  });
}

/** Whether something of this project lives at its host. */
export async function siteExists(deps: Pick<ReleasesDeps, 'db'>, projectId: string) {
  return withSystem(deps.db, async (c) => {
    const found = await c.query(
      'select 1 from release_sites where project_id = $1 and key_id is not null limit 1',
      [projectId],
    );
    return found.rowCount === 1;
  });
}

/** Where the versions of a project answer now, by what their keys are called (spec 047). */
export async function siteAddresses(
  deps: Pick<ReleasesDeps, 'db'>,
  projectId: string,
): Promise<{ development?: string; production?: string }> {
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ stage: Stage; address: string }>(
      `select s.stage, s.address from release_sites s
       where s.project_id = $1 and s.address is not null and exists (select 1 from releases r
         where r.project_id = s.project_id and r.stage = s.stage and r.state = 'live')`,
      [projectId],
    );
    return Object.fromEntries(
      found.rows.map((r) => [r.stage === 'production' ? 'production' : 'development', r.address]),
    );
  });
}

/** Removes the site, both halves of its key, then what Pono kept of it (C11). */
async function removeSite(deps: ReleasesDeps, projectId: string, stage: Stage): Promise<boolean> {
  return inOrder(projectId, async () => {
    const site = await siteOf(deps.db, projectId, stage);
    if (!site) return false;
    await withSystem(deps.db, (c) =>
      c.query(
        `update releases set state = 'replaced', ended_at = now()
         where project_id = $1 and stage = $2 and state = any ($3)`,
        [projectId, stage, OPEN],
      ),
    );
    moved(projectId);
    if (site.key_id || site.external_id) {
      const hosting = await deps.hosting.of(projectId);
      if (!hosting) throw new AppError('release_no_hosting', 409);
      await hosting.sites.remove(hosting.access, { id: site.external_id, keyId: site.key_id });
    }
    const facts =
      site.code_key_id || site.snapshot_id || site.kept_branch
        ? await projectFacts(deps, projectId, stage)
        : null;
    if (facts?.databaseId) {
      if (site.snapshot_id) await deps.databases.clear(facts.databaseId);
      if (site.kept_branch) await deps.databases.forget(facts.databaseId, site.kept_branch);
    }
    if (facts && site.code_key_id) {
      await deps.code.removeReadKey(facts.repository, site.code_key_id);
    }
    await withSystem(deps.db, async (c) => {
      await c.query('delete from releases where project_id = $1 and stage = $2', [
        projectId,
        stage,
      ]);
      if (stage === 'production')
        await c.query('delete from release_domains where project_id = $1', [projectId]);
      await c.query('delete from release_sites where project_id = $1 and stage = $2', [
        projectId,
        stage,
      ]);
    });
    moved(projectId);
    return true;
  });
}

export async function takeDown(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  stage: Stage = 'staging',
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  let removed: boolean;
  try {
    removed = await removeSite(deps, project.id, stage);
  } catch (error) {
    if (error instanceof AppError) throw error;
    const code = codeOf(error);
    throw new AppError(code === 'release_failed' ? 'release_not_removed' : code, 422);
  }
  if (!removed) throw new AppError('not_found', 404);
  if (stage === 'production') deps.watch?.gone(project.id);
  await journal(
    deps,
    { account_id: person.id, project_id: project.id, stage },
    person.login,
    'release.taken_down',
  );
}

/** The sites people see, for what watches them; read once, at the start. */
export async function liveSites(
  deps: Pick<ReleasesDeps, 'db'>,
): Promise<{ projectId: string; accountId: string; address: string }[]> {
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ project_id: string; account_id: string; address: string }>(
      `select t.project_id, t.account_id, t.address from release_sites t
       where t.stage = 'production' and t.address is not null and exists (
         select 1 from releases r where r.project_id = t.project_id and r.stage = 'production'
           and r.state = 'live')`,
    );
    return found.rows.map((r) => ({
      projectId: r.project_id,
      accountId: r.account_id,
      address: r.address,
    }));
  });
}

/** The project is being deleted: its sites first. */
export async function forgetReleases(
  deps: ReleasesDeps,
  input: { projectId: string },
): Promise<void> {
  try {
    await removeSite(deps, input.projectId, 'production');
    deps.watch?.gone(input.projectId);
    await removeSite(deps, input.projectId, 'staging');
  } catch (error) {
    // Said, never skipped: a site would stay online without Pono knowing it.
    deps.onFailure?.('release_remove', error);
    throw new AppError('release_not_removed', 409);
  }
}

/** Where the project is released, and its releases; never a key (C7). */
export async function projectReleases(
  deps: ReleasesDeps,
  person: Pick<Person, 'id'>,
  slug: string,
  stage: Stage = 'staging',
): Promise<ProjectReleasesResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const [hosting, site] = [
    await deps.hosting.of(project.id),
    await siteOf(deps.db, project.id, stage),
  ];
  // Looking also reads the state again: a lost notice costs one look, not a release.
  await settleSoon(deps, project.id);
  const { rows, specs } = await withAccount(deps.db, person.id, async (c) => ({
    rows: (
      await c.query<ReleaseRow>(
        `select ${RELEASE} from releases where project_id = $1 and stage = $2
         order by created_at desc limit ${LISTED}`,
        [project.id, stage],
      )
    ).rows,
    specs: (
      await c.query<{ id: string; number: string; title: string }>(
        `select id, number, title from specs where project_id = $1 and state = 'on_staging'
         order by number`,
        [project.id],
      )
    ).rows,
  }));
  // Read at the code host only while nothing is online yet.
  const paths =
    hosting && stage === 'staging' && !site?.external_id
      ? await deps.code.paths(project.id).catch(() => null)
      : null;
  const live = rows.find((r) => r.state === 'live');
  const spec = (id: string) => specs.find((s) => s.id === id);
  return {
    hosting: hosting && {
      kind: hosting.kind,
      name: hosting.name,
      label: hosting.label,
      place: hosting.placeName,
    },
    missing: hosting && paths ? missingFor(hosting.sites.needs, paths) : [],
    prepareSpec: (await openSpec(deps.db, site?.prepare_spec ?? null)) ? site!.prepare_spec : null,
    address: live ? (site?.address ?? null) : null,
    exists: Boolean(site?.key_id),
    pending: live ? specs.filter((s) => !live.spec_ids.includes(s.id)) : [],
    accepted: specs.length,
    releases: rows.map((r, i) => {
      // What this one brought: the specs the release before it did not have.
      const before = rows.slice(i + 1).find((o) => o.state === 'live');
      return {
        id: r.id,
        // Online in its time; the address now shows a newer one.
        state: r.state === 'live' && r !== live ? 'replaced' : r.state,
        commit: r.commit_sha,
        failure: r.failure,
        detail: r.detail,
        fixSpec: r.fix_spec,
        back: r.back_to !== null,
        domain: r.domain,
        image: r.pictured,
        specs: r.spec_ids
          .filter((id) => !before?.spec_ids.includes(id))
          .flatMap((id) => spec(id) ?? []),
        at: r.created_at.toISOString(),
        endedAt: r.ended_at?.toISOString() ?? null,
      };
    }),
  };
}

const looked = new Map<string, number>();
/** At most one look at the host every ten seconds, and never a page that waits for it. */
async function settleSoon(deps: ReleasesDeps, projectId: string) {
  if (Date.now() - (looked.get(projectId) ?? 0) < 10_000) return;
  looked.set(projectId, Date.now());
  if (looked.size > 500) looked.clear();
  void settle(deps, projectId).catch(() => undefined);
}

export async function releaseImage(
  deps: Pick<ReleasesDeps, 'db'>,
  person: Pick<Person, 'id'>,
  slug: string,
  id: string,
): Promise<{ bytes: Buffer; mime: string }> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError('not_found', 404);
  const project = await findProject(deps.db, person.id, slug);
  const row = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{ image: Buffer | null; image_mime: string | null }>(
      'select image, image_mime from releases where id = $1 and project_id = $2',
      [id, project.id],
    );
    return found.rows[0];
  });
  if (!row?.image) throw new AppError('not_found', 404);
  return { bytes: row.image, mime: row.image_mime ?? 'image/webp' };
}

/** Since when everyone sees the version online; null when nothing is (spec 041). */
export async function liveSince(
  deps: Pick<ReleasesDeps, 'db'>,
  projectId: string,
): Promise<{ since: Date; first: Date; host: string | null } | null> {
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ created_at: Date; first_at: Date; address: string | null }>(
      `select r.created_at, t.address, (select min(f.created_at) from releases f
           where f.project_id = r.project_id and f.stage = r.stage
             and f.state in ('live', 'replaced')) as first_at
       from releases r
       join release_sites t on t.project_id = r.project_id and t.stage = r.stage
       where r.project_id = $1 and r.stage = 'production' and r.state = 'live'
       order by r.created_at desc limit 1`,
      [projectId],
    );
    const row = found.rows[0];
    return row
      ? {
          since: row.created_at,
          first: row.first_at,
          host: row.address && new URL(row.address).hostname,
        }
      : null;
  });
}

/** When each of these specs came online for everyone, the first time; absent while it has not (spec 043). */
export async function onlineSince(
  deps: Pick<ReleasesDeps, 'db'>,
  projectId: string,
  specIds: readonly string[],
): Promise<Map<string, Date>> {
  if (!specIds.length) return new Map();
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ spec: string; at: Date }>(
      `select spec::text as spec, min(r.created_at) as at
       from releases r, unnest(r.spec_ids) as spec
       where r.project_id = $1 and r.stage = 'production' and r.state in ('live', 'replaced')
         and spec::text = any ($2::text[]) group by spec`,
      [projectId, specIds],
    );
    return new Map(found.rows.map((row) => [row.spec, row.at]));
  });
}

/** Which specs are in the versions people see now, across the person's projects (spec 053). */
export async function specsOnline(
  deps: Pick<ReleasesDeps, 'db'>,
  accountId: string,
): Promise<string[]> {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{ spec: string }>(
      `select distinct spec::text as spec from releases r, unnest(r.spec_ids) as spec
       where r.account_id = $1 and r.stage = 'production' and r.state = 'live'`,
      [accountId],
    );
    return found.rows.map((row) => row.spec);
  });
}

const DELIVERED: Measure = {
  key: 'specs_online',
  name: { fr: 'Specs mises en ligne', en: 'Specs put online' },
  unit: 'count',
  better: 'up',
};

/** The specs that came online in a period, as a measure (spec 041): each counts the first time. */
export const releaseMeasures = (deps: Pick<ReleasesDeps, 'db'>) => ({
  measures: [DELIVERED],
  async read(projectId: string, periods: Record<'now' | 'before', { from: Date; to: Date }>) {
    const counts = await withSystem(deps.db, async (c) => {
      const found = await c.query<{ now: number; before: number }>(
        `select count(*) filter (where at >= $2 and at < $3)::int as now,
           count(*) filter (where at >= $4 and at < $2)::int as before
         from (select min(r.created_at) as at from releases r, unnest(r.spec_ids) as spec
           where r.project_id = $1 and r.stage = 'production' and r.state in ('live', 'replaced')
           group by spec) first`,
        [projectId, periods.now.from, periods.now.to, periods.before.from],
      );
      return found.rows[0]!;
    });
    return { now: { specs_online: counts.now }, before: { specs_online: counts.before } };
  },
});
