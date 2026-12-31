import type { LiveChecksResponse, LiveReleasesResponse } from '@pono/contracts';
import { AppError, withAccount, withSystem } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  begin,
  inOrder,
  journal,
  latest,
  moved,
  ownVariables,
  projectFacts,
  projectReleases,
  siteOf,
  type ReleaseRow,
  type ReleasesDeps,
} from './application.ts';
import { breakingMigrations, OPEN } from './domain.ts';
import { projectDomain } from './domains.ts';

interface Person {
  id: string;
  login: string;
}
type Source = 'console' | 'assistant';
type Check = LiveChecksResponse['checks'][number];

/** The live releases, the newest first, with what tells which one people see. */
const liveRows = (deps: Pick<ReleasesDeps, 'db'>, accountId: string, projectId: string) =>
  withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<
      Pick<
        ReleaseRow,
        | 'id'
        | 'state'
        | 'failure'
        | 'deploy_id'
        | 'back_to'
        | 'undone'
        | 'breaking'
        | 'commit_sha'
        | 'restored_at'
        | 'created_at'
        | 'spec_ids'
        | 'domain'
      >
    >(
      `select id, state, failure, deploy_id, back_to, undone, breaking, commit_sha, restored_at,
         created_at, spec_ids, domain
       from releases where project_id = $1 and stage = 'production'
         and (state = 'live' or failure = 'release_no_answer')
       order by created_at desc limit 20`,
      [projectId],
    );
    const rows = found.rows;
    // Built but not answering, a release is still the one people reach.
    const served = rows[0] ?? null;
    // A new address is not a new version (spec 029): the one it carries is the last before it.
    const versions = rows.filter((r) => !r.domain);
    const shown = served?.domain ? (versions[0] ?? served) : served;
    // What people saw before this one; when that was itself a going back, the version it served.
    const before = versions.find((r) => r !== shown && r.state === 'live');
    const target = before?.back_to ? rows.find((r) => r.id === before.back_to) : before;
    const previous = shown && !shown.back_to && target?.deploy_id ? target : null;
    const undone = served?.back_to ? rows.find((r) => r.id === served.undone) : null;
    return { served, shown, previous, undone };
  });

/** What the person sees of the release everyone sees. */
export async function liveReleases(
  deps: ReleasesDeps,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<LiveReleasesResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const [read, { served, shown, previous, undone }, site, domain, hosting] = [
    await projectReleases(deps, person, slug, 'production'),
    await liveRows(deps, person.id, project.id),
    await siteOf(deps.db, project.id, 'production'),
    await projectDomain(deps, project.id),
    await deps.hosting.of(project.id),
  ];
  const copy =
    served?.back_to && !served.restored_at && site?.snapshot_release === served.undone
      ? site?.snapshot_at
      : null;
  return {
    ...read,
    previous: previous && {
      id: previous.id,
      at: previous.created_at.toISOString(),
      needsDatabase: shown!.breaking,
    },
    database: copy ? { at: copy.toISOString(), needed: undone?.breaking ?? false } : null,
    domain,
    domains: Boolean(read.address && hosting?.sites.domains && deps.dns),
    restoredAt: served?.restored_at?.toISOString() ?? null,
  };
}

/** The same checks for every project, whatever its method (C2, C3, C4). */
export async function liveChecks(
  deps: ReleasesDeps,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<LiveChecksResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const facts = await projectFacts(deps, project.id, 'production');
  // Compared with what people see: after going back, that is not the end of main.
  const { served } = await liveRows(deps, person.id, project.id);
  const [ahead, test, given, needed, changed, site, load] = await Promise.all([
    deps.code.ahead(facts.repository, served?.commit_sha ?? null),
    latest(deps.db, project.id, 'staging'),
    deps.secrets(person.id, project.id, 'production'),
    deps.secrets(person.id, project.id, 'staging'),
    served ? (deps.changedKeys?.(person.id, project.id, served.created_at) ?? []) : [],
    siteOf(deps.db, project.id, 'production'),
    deps.load?.(project.id) ?? null,
  ]);
  // A site receives its keys at a release only: one removed since is still there.
  const own = ownVariables(deps, person.id, project.id);
  const removed = served
    ? (site?.names ?? []).filter((name) => !(name in given) && !own.includes(name))
    : [];
  const ok = (id: Check['id']): Check => ({ id, state: 'ok', reason: null, items: [] });
  const testCheck = (): Check => {
    const no = (reason: string): Check => ({ id: 'test', state: 'blocks', reason, items: [] });
    if (!test) return no('test_missing');
    if (OPEN.includes(test.state)) return no('test_moving');
    if (test.state !== 'live') return no('test_failed');
    // What goes live is what the person could try, to the commit.
    return test.commit_sha && test.commit_sha !== ahead.commit ? no('test_behind') : ok('test');
  };
  const ciCheck = (): Check =>
    ahead.checks === 'success'
      ? ok('ci')
      : ahead.checks === 'none'
        ? { id: 'ci', state: 'warns', reason: 'ci_none', items: [] }
        : { id: 'ci', state: 'blocks', reason: `ci_${ahead.checks}`, items: ahead.failed };
  const lacking = Object.keys(needed).filter((name) => !(name in given));
  const breaking = breakingMigrations(ahead.migrations);
  return {
    commit: ahead.commit,
    changes: ahead.commits,
    keys: [...new Set([...changed, ...removed])].sort(),
    checks: [
      testCheck(),
      ciCheck(),
      lacking.length
        ? { id: 'keys', state: 'warns', reason: 'keys_missing', items: lacking }
        : ok('keys'),
      breaking.length || !ahead.whole
        ? {
            id: 'migrations',
            state: 'warns',
            reason: ahead.whole ? 'migrations_breaking' : 'migrations_unread',
            items: breaking,
          }
        : ok('migrations'),
      ...(load
        ? [
            load.held < load.wanted
              ? {
                  id: 'load' as const,
                  state: 'warns' as const,
                  reason: 'load_low',
                  items: [String(load.held), String(load.wanted)],
                }
              : ok('load'),
          ]
        : []),
    ],
  };
}

/**
 * Puts online for everyone what the test release shows, on the person's word only (C1, C11).
 * `commit` is the one the person saw the checks of; `accept` names the warnings they accept.
 */
export async function goLive(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  input: { commit: string; accept: readonly string[] },
  source: Source,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (project.state !== 'ready') throw new AppError('project_not_ready', 409);
  const hosting = await deps.hosting.of(project.id);
  if (!hosting) throw new AppError('release_no_hosting', 409);
  const last = await latest(deps.db, project.id, 'production');
  // Two at once would copy the database in the middle of a release.
  if (last && OPEN.includes(last.state)) throw new AppError('release_busy', 409);
  const read = await liveChecks(deps, person, slug);
  if (read.commit !== input.commit) throw new AppError('release_moved', 409);
  if (read.checks.some((c) => c.state === 'blocks')) throw new AppError('release_not_ready', 409);
  const warned = read.checks.filter((c) => c.state === 'warns').map((c) => c.id);
  if (warned.some((id) => !input.accept.includes(id))) throw new AppError('release_confirm', 409);
  const test = await latest(deps.db, project.id, 'staging');
  await begin(
    deps,
    { id: project.id, accountId: person.id, slug: project.slug },
    hosting,
    source,
    person.login,
    'production',
    { wanted: read.commit, specs: test!.spec_ids, accepted: warned },
  );
}

/** Serves the version before again; the database keeps everything written since (C7). */
export async function goBack(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  source: Source,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  const hosting = await deps.hosting.of(project.id);
  if (!hosting) throw new AppError('release_no_hosting', 409);
  const last = await latest(deps.db, project.id, 'production');
  if (last && OPEN.includes(last.state)) throw new AppError('release_busy', 409);
  const { shown, previous } = await liveRows(deps, person.id, project.id);
  if (!shown || !previous) throw new AppError('release_no_earlier', 409);
  await begin(
    deps,
    { id: project.id, accountId: person.id, slug: project.slug },
    hosting,
    source,
    person.login,
    'production',
    { back: { to: previous.id, undone: shown.id }, specs: previous.spec_ids },
  );
}

/**
 * Serves the version before again when one spec alone separates it from what people see (spec 074).
 * False when something else would leave with it, or when the version before may not read the database.
 */
export async function goBackOn(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  specId: string,
  source: Source,
): Promise<boolean> {
  const project = await findProject(deps.db, person.id, slug);
  const { shown, previous } = await liveRows(deps, person.id, project.id);
  if (!shown || !previous || shown.breaking) return false;
  const added = shown.spec_ids.filter((id) => !previous.spec_ids.includes(id));
  if (added.length !== 1 || added[0] !== specId) return false;
  try {
    await goBack(deps, person, slug, source);
    return true;
  } catch (error) {
    if (!(error instanceof AppError)) deps.onFailure?.('release_back', error);
    return false;
  }
}

/**
 * Puts the database back as it was before the release that was undone, on the project's written
 * name (C8). What was written since leaves the site; it is kept aside until the next release.
 */
export async function restoreDatabase(
  deps: ReleasesDeps,
  person: Person,
  slug: string,
  name: unknown,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (typeof name !== 'string' || name.trim() !== project.name)
    throw new AppError('confirmation_mismatch', 422);
  await inOrder(project.id, async () => {
    const last = await latest(deps.db, project.id, 'production');
    if (last && OPEN.includes(last.state)) throw new AppError('release_busy', 409);
    const { served } = await liveRows(deps, person.id, project.id);
    const site = await siteOf(deps.db, project.id, 'production');
    const facts = await projectFacts(deps, project.id, 'production');
    if (
      !served?.back_to ||
      served.restored_at ||
      !site?.snapshot_id ||
      site.snapshot_release !== served.undone ||
      !facts.databaseId
    )
      throw new AppError('release_no_copy', 409);
    let kept: string | null;
    try {
      ({ kept } = await deps.databases.restore(facts.databaseId, site.snapshot_id));
    } catch (error) {
      deps.onFailure?.('release_restore', error);
      throw new AppError('release_database_failed', 502);
    }
    await withSystem(deps.db, async (c) => {
      await c.query('update releases set restored_at = now() where id = $1', [served.id]);
      await c.query(
        "update release_sites set kept_branch = $2 where project_id = $1 and stage = 'production'",
        [project.id, kept],
      );
    });
    await journal(
      deps,
      { account_id: person.id, project_id: project.id, stage: 'production' },
      person.login,
      'release.database_restored',
      { copy: site.snapshot_at?.toISOString() },
    );
  });
  moved(project.id);
}
