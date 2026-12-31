import { langOf, type Measure, type SignalsResponse } from '@pono/contracts';
import { AppError, createQueue, recordJournal, withAccount, withSystem } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  Fault,
  fingerprint,
  GRACE_MS,
  kept,
  KEPT_DAYS,
  MAX_OPEN_SIGNALS,
  MAX_REPAIRS,
  nextHour,
  PER_MINUTE,
  repairRequest,
  REPORTER,
  TRACKER,
  RETRIES_MS,
  setupRequest,
  type SignalKind,
  type SignalState,
} from './domain.ts';
import { lookPackages, packagesRead, rememberPackages } from './packages.ts';
import type { Person, SignalsDeps, WatchedSite } from './ports.ts';

interface SignalRow {
  id: string;
  project_id: string;
  account_id: string;
  kind: SignalKind;
  fingerprint: string;
  message: string;
  detail: string | null;
  path: string | null;
  count: number;
  state: SignalState;
  returned: boolean;
  spec_id: string | null;
  first_at: Date;
  last_at: Date;
  since: Date;
}

const nowOf = (deps: SignalsDeps) => deps.now?.() ?? new Date();
const wait = (deps: SignalsDeps, ms: number) =>
  deps.pause?.(ms) ?? new Promise<void>((resolve) => setTimeout(resolve, ms).unref());

/** One thing at a time on a project: the same fault told twice at once makes one signal. */
const inOrder = createQueue();

/* ---- the live site ---- */

const passContext = (projectId: string) => `signals:${projectId}`;

/** What the live site gets to tell its errors; never given to the sandbox or the test release. */
export const signalVariables = (
  deps: Pick<SignalsDeps, 'vault' | 'publicUrl'>,
  accountId: string,
  projectId: string,
): Record<string, string> => ({
  PONO_SIGNALS_URL: `${deps.publicUrl.replace(/\/$/, '')}/webhooks/signals/${projectId}`,
  PONO_SIGNALS_TOKEN: deps.vault.seal(accountId, passContext(projectId)),
});

/** The sites people see, given once at start; from then on each release says its own. */
export async function watchSites(
  deps: SignalsDeps,
  sites: readonly { projectId: string; accountId: string; address: string }[],
): Promise<number> {
  if (!sites.length) return 0;
  const down = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ project_id: string }>(
      "select project_id from signals where kind = 'down' and state in ('open', 'fixing')",
    );
    return new Set(found.rows.map((r) => r.project_id));
  });
  for (const site of sites)
    deps.memory.sites.set(site.projectId, {
      ...site,
      lookedAt: null,
      down: down.has(site.projectId),
    });
  await rememberPackages(deps);
  await prune(deps);
  deps.wakeAt?.(nextHour(nowOf(deps)));
  return sites.length;
}

/** A release is online: what it repairs is repaired, what it no longer holds is not (C8). */
export async function siteLive(
  deps: SignalsDeps,
  site: { projectId: string; accountId: string; address: string; specIds: readonly string[] },
): Promise<void> {
  const now = nowOf(deps);
  await inOrder(site.projectId, async () => {
    await withSystem(deps.db, async (c) => {
      await c.query(
        `update signals set state = 'fixed', since = $3, returned = false
         where project_id = $1 and state = 'fixing' and kind <> 'checks' and spec_id = any ($2)`,
        [site.projectId, site.specIds, now],
      );
      // Going back took a repair away: it exists, it is only not online.
      await c.query(
        `update signals set state = 'fixing', since = $3
         where project_id = $1 and state = 'fixed' and kind = 'error'
           and spec_id is not null and not (spec_id = any ($2))`,
        [site.projectId, site.specIds, now],
      );
      // Pono has just opened the page.
      await c.query(
        `update signals set state = 'fixed', since = $2
         where project_id = $1 and kind = 'down' and state in ('open', 'fixing')`,
        [site.projectId, now],
      );
    });
    forgetSeen(deps, site.projectId);
    deps.memory.sites.set(site.projectId, {
      projectId: site.projectId,
      accountId: site.accountId,
      address: site.address,
      lookedAt: now,
      down: false,
    });
  });
  deps.wakeAt?.(nextHour(now));
  deps.onMoved?.(site.projectId);
}

/** The site left the web, or its project is deleted: nothing is watched nor accepted any more. */
export function siteGone(deps: Pick<SignalsDeps, 'memory'>, projectId: string): void {
  deps.memory.sites.delete(projectId);
  deps.memory.minutes.delete(projectId);
  forgetSeen(deps, projectId);
}

function forgetSeen(deps: Pick<SignalsDeps, 'memory'>, projectId: string) {
  for (const [key, one] of deps.memory.seen)
    if (one.projectId === projectId) deps.memory.seen.delete(key);
}

/* ---- what comes in ---- */

/** What the application says (C9): `refused` without the right pass, `slow` when it says too much. */
export async function faultReceived(
  deps: SignalsDeps,
  projectId: string,
  pass: string,
  body: unknown,
): Promise<'ok' | 'refused' | 'slow' | 'invalid'> {
  let accountId: string;
  try {
    accountId = deps.vault.open(pass, passContext(projectId));
  } catch {
    return 'refused';
  }
  const { memory } = deps;
  // A site taken down may still have open pages.
  if (memory.sites.get(projectId)?.accountId !== accountId) return 'ok';
  const now = +nowOf(deps);
  const minute = memory.minutes.get(projectId);
  if (!minute || now - minute.from >= 60_000)
    memory.minutes.set(projectId, { from: now, count: 1 });
  else if ((minute.count += 1) > PER_MINUTE) return 'slow';
  const read = Fault.safeParse(body);
  if (!read.success) return 'invalid';
  const fault = kept(read.data);
  const key = `${projectId} ${fault.fingerprint}`;
  const seen = memory.seen.get(key);
  if (seen) {
    seen.more += 1;
    return 'ok';
  }
  const noted = await note(deps, { projectId, accountId }, { kind: 'error', ...fault }, 1);
  // Counted in memory from now on, written once an hour (C12).
  if (noted) memory.seen.set(key, { projectId, fingerprint: fault.fingerprint, more: 0 });
  return 'ok';
}

/** The checks of a shared branch ended (C5). */
export async function checksEnded(
  deps: SignalsDeps,
  event: { fullName: string; branch: string; red: boolean },
): Promise<void> {
  if (!['staging', 'main'].includes(event.branch)) return;
  const project = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; account_id: string; known: boolean }>(
      `select p.id, p.account_id, exists (select 1 from signals s where s.project_id = p.id
         and s.fingerprint = $2 and s.state in ('open', 'fixing')) as known
       from projects p join project_resources r on r.project_id = p.id and r.step = 'repository'
       where r.external_id = $1`,
      [event.fullName, fingerprint('checks', event.branch, '')],
    );
    return found.rows[0];
  });
  if (!project) return;
  if (!event.red) {
    if (project.known) await close(deps, project.id, fingerprint('checks', event.branch, ''));
    return;
  }
  const names = await deps.failedChecks(event.fullName, event.branch).catch(() => []);
  // The host refused to run them: nothing broke in the code.
  if (!names) return;
  await note(
    deps,
    { projectId: project.id, accountId: project.account_id },
    {
      kind: 'checks',
      message: `${event.branch}${names.length ? `: ${names.join(', ')}` : ''}`.slice(0, 300),
      detail: null,
      path: null,
      fingerprint: fingerprint('checks', event.branch, ''),
    },
    1,
  );
}

/**
 * Once an hour, at the hour: writes what was counted and opens each live site. A site that answers
 * writes nothing. Returns the next hour, or null without any site.
 */
export async function look(deps: SignalsDeps): Promise<Date | null> {
  const counted = [...deps.memory.seen.values()].filter((one) => one.more > 0);
  for (const one of counted) {
    const site = deps.memory.sites.get(one.projectId);
    const { more } = one;
    one.more = 0;
    if (site)
      await recount(deps, site, one.fingerprint, more).catch((error) =>
        deps.onFailure?.('signal_count', error),
      );
  }
  const sites = [...deps.memory.sites.values()];
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let site = sites.shift(); site; site = sites.shift()) {
        await lookAt(deps, site).catch((error) => deps.onFailure?.('signal_look', error));
        await lookPackages(deps, site, nowOf(deps), {
          note: (found) => note(deps, site, found, 1),
          close: (print) => close(deps, site.projectId, print),
        }).catch((error) => deps.onFailure?.('signal_packages', error));
      }
    }),
  );
  return deps.memory.sites.size ? nextHour(nowOf(deps)) : null;
}

async function lookAt(deps: SignalsDeps, site: WatchedSite): Promise<void> {
  let status: number | null = null;
  for (const pause of [0, ...RETRIES_MS]) {
    if (pause) await wait(deps, pause);
    // Released again or taken down meanwhile: someone else has looked.
    if (deps.memory.sites.get(site.projectId) !== site) return;
    status = await deps.visit(site.address).catch(() => null);
    site.lookedAt = nowOf(deps);
    if (status !== null && status < 400) {
      if (site.down) {
        site.down = false;
        await close(deps, site.projectId, 'down');
      }
      return;
    }
    // Known already: no need to ask three times.
    if (site.down) return;
  }
  site.down = true;
  await note(
    deps,
    site,
    {
      kind: 'down',
      message: status === null ? 'No answer' : `HTTP ${status}`,
      detail: null,
      path: '/',
      fingerprint: 'down',
    },
    1,
  );
}

/* ---- one signal ---- */

/** Writes a fault; false when it is only the last breath of a version just replaced. */
async function note(
  deps: SignalsDeps,
  project: { projectId: string; accountId: string },
  fault: Pick<SignalRow, 'kind' | 'message' | 'detail' | 'path' | 'fingerprint'>,
  times: number,
): Promise<boolean> {
  return inOrder(project.projectId, async () => {
    const now = nowOf(deps);
    const result = await withSystem(deps.db, async (c) => {
      const found = await c.query<SignalRow>(
        'select * from signals where project_id = $1 and fingerprint = $2 for update',
        [project.projectId, fault.fingerprint],
      );
      const before = found.rows[0];
      if (!before) {
        const added = await c.query<SignalRow>(
          `insert into signals (project_id, account_id, kind, fingerprint, message, detail, path,
             count, first_at, last_at, since)
           select p.id, p.account_id, $3, $4, $5, $6, $7, $8, $9, $9, $9 from projects p
           where p.id = $1 and p.account_id = $2 and (select count(*) from signals s
             where s.project_id = p.id and s.state in ('open', 'fixing')) < $10
           returning *`,
          [
            project.projectId,
            project.accountId,
            fault.kind,
            fault.fingerprint,
            fault.message,
            fault.detail,
            fault.path,
            times,
            now,
            MAX_OPEN_SIGNALS,
          ],
        );
        return { fresh: added.rows[0] ?? null, last: false };
      }
      const last = before.state === 'fixed' && +now - +before.since < GRACE_MS;
      const back = before.state === 'fixed' && !last;
      const updated = await c.query<SignalRow>(
        `update signals set count = count + $2, last_at = $3, message = $4,
           state = case when $5 then 'open' else state end,
           -- « Came back » is said of a repair, not of a site that answers again by itself.
           returned = returned or ($5 and spec_id is not null),
           spec_id = case when $5 then null else spec_id end,
           since = case when $5 then $3 else since end
         where id = $1 returning *`,
        [before.id, times, now, fault.message, back],
      );
      return { fresh: back ? updated.rows[0]! : null, last };
    });
    await prune(deps);
    if (result.fresh) {
      await journal(deps, result.fresh, 'pono', 'signal.opened');
      const { id } = result.fresh;
      // Apart: the application that tells an error does not wait for a spec to be written.
      void inOrder(project.projectId, () => actOn(deps, id)).catch((error) =>
        deps.onFailure?.('signal_act', error),
      );
    }
    deps.onMoved?.(project.projectId);
    return !result.last;
  });
}

async function recount(
  deps: SignalsDeps,
  site: WatchedSite,
  print: string,
  more: number,
): Promise<void> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<SignalRow>(
      'select * from signals where project_id = $1 and fingerprint = $2',
      [site.projectId, print],
    );
    return found.rows[0];
  });
  if (row) await note(deps, site, row, more);
}

/** What was broken works again without anyone's word. */
async function close(deps: SignalsDeps, projectId: string, print: string): Promise<void> {
  const row = await withSystem(deps.db, async (c) => {
    const closed = await c.query<SignalRow>(
      `update signals set state = 'fixed', since = $3 where project_id = $1 and fingerprint = $2
         and state in ('open', 'fixing') returning *`,
      [projectId, print, nowOf(deps)],
    );
    return closed.rows[0];
  });
  if (!row) return;
  await journal(deps, row, 'pono', 'signal.closed');
  deps.onMoved?.(projectId);
}

async function actOn(deps: SignalsDeps, id: string): Promise<void> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<SignalRow>(
      "select * from signals where id = $1 and state = 'open'",
      [id],
    );
    return found.rows[0];
  });
  if (!row) return;
  await act(deps, row);
  deps.onMoved?.(row.project_id);
}

/** A repair is proposed, or the person is told; a site that does not answer is always told first. */
async function act(deps: SignalsDeps, row: SignalRow): Promise<void> {
  const tell = () =>
    deps
      .onWaiting?.({ accountId: row.account_id, signalId: row.id })
      .catch((error: unknown) => deps.onFailure?.('signal_notice', error));
  // Upkeep is no alarm: it waits on the screen.
  if (row.kind === 'old' && (await deps.level(row.project_id)) === 'signal') return;
  if (row.kind === 'down' || (await deps.level(row.project_id)) === 'signal')
    return void (await tell());
  if (!(await placeLeft(deps, row.project_id))) return;
  try {
    const project = await ownerOf(deps, row.project_id);
    const spec = await deps.propose(
      { id: row.account_id, login: project.login },
      project.slug,
      repairRequest(row, project.lang),
    );
    await repairing(deps, row.id, spec.id);
  } catch (error) {
    // No agent connected, no repository to read: the person still hears of it.
    if (!(error instanceof AppError)) deps.onFailure?.('signal_propose', error);
    if (row.kind !== 'old') await tell();
  }
}

async function placeLeft(deps: SignalsDeps, projectId: string): Promise<boolean> {
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ open: number }>(
      `select count(*)::int as open from signals g join specs s on s.id = g.spec_id
       where g.project_id = $1 and g.state = 'fixing' and s.state not in ('on_staging', 'abandoned')`,
      [projectId],
    );
    return found.rows[0]!.open < MAX_REPAIRS;
  });
}

const repairing = (deps: SignalsDeps, id: string, specId: string) =>
  withSystem(deps.db, (c) =>
    c.query("update signals set state = 'fixing', spec_id = $2, since = $3 where id = $1", [
      id,
      specId,
      nowOf(deps),
    ]),
  );

/** The project's address, its owner, and the language its specs are written in. */
async function ownerOf(deps: SignalsDeps, projectId: string) {
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ slug: string; login: string; text: string }>(
      `select p.slug, a.login, concat_ws(' ', p.idea,
         (select string_agg(s.title || ' ' || left(s.request, 300), ' ') from (
            select title, request from specs where project_id = p.id
            order by created_at desc limit 3) s)) as text
       from projects p join accounts a on a.id = p.account_id where p.id = $1`,
      [projectId],
    );
    const row = found.rows[0];
    if (!row) throw new AppError('not_found', 404);
    return { slug: row.slug, login: row.login, lang: langOf(row.text) };
  });
}

/**
 * A spec ended, or the level changed: a refused repair is a fault the person accepts, repaired
 * checks are repaired on the shared branch already, and the next faults take the places left (C7).
 */
export async function signalsSettled(deps: SignalsDeps, projectId: string): Promise<void> {
  await inOrder(projectId, async () => {
    const waiting = await withSystem(deps.db, async (c) => {
      const ended = await c.query(
        `update signals g set state = case when s.state = 'abandoned' then 'ignored' else 'fixed' end,
           since = $2
         from specs s where s.id = g.spec_id and g.project_id = $1 and g.state = 'fixing'
           and (s.state = 'abandoned' or (s.state = 'on_staging' and g.kind = 'checks'))`,
        [projectId, nowOf(deps)],
      );
      const open = await c.query<SignalRow>(
        `select * from signals where project_id = $1 and state = 'open' and kind <> 'down'
         order by count desc, first_at limit $2`,
        [projectId, MAX_REPAIRS],
      );
      return { ended: ended.rowCount, open: open.rows };
    });
    if (waiting.open.length && (await deps.level(projectId)) !== 'signal')
      for (const row of waiting.open) await act(deps, row);
    if (waiting.ended || waiting.open.length) deps.onMoved?.(projectId);
  });
}

async function prune(deps: SignalsDeps): Promise<void> {
  const now = +nowOf(deps);
  if (now - deps.memory.prunedAt < 24 * 3_600_000) return;
  deps.memory.prunedAt = now;
  await withSystem(deps.db, (c) =>
    c.query(
      // A flaw is told once: it is remembered as long as it is there, or set aside.
      `delete from signals where last_at < $1
         and not (kind = 'package' and state in ('open', 'fixing', 'ignored'))`,
      [new Date(now - KEPT_DAYS * 86_400_000)],
    ),
  );
}

async function journal(deps: SignalsDeps, row: SignalRow, actor: string, kind: string) {
  await withSystem(deps.db, async (c) => {
    const found = await c.query<{ slug: string }>('select slug from projects where id = $1', [
      row.project_id,
    ]);
    await recordJournal(c, {
      accountId: row.account_id,
      actor,
      kind,
      subject: found.rows[0]?.slug ?? '',
      data: { signal: row.kind },
    });
  });
}

/* ---- the person ---- */

const LISTED = 20;

export async function readSignals(
  deps: SignalsDeps,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<SignalsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const site = deps.memory.sites.get(project.id);
  const { rows, setup, told } = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<
      SignalRow & { number: string | null; title: string | null; spec_state: string | null }
    >(
      `select g.*, s.number, s.title, s.state as spec_state from signals g
       left join specs s on s.id = g.spec_id where g.project_id = $1
       order by array_position(array['open', 'fixing', 'fixed', 'ignored'], g.state), g.last_at desc
       limit $2`,
      [project.id, LISTED],
    );
    const asked = await c.query<{ id: string }>(
      `select s.id from signal_setups u join specs s on s.id = u.spec_id
       where u.project_id = $1 and s.state not in ('abandoned', 'on_staging')`,
      [project.id],
    );
    const errors = await c.query(
      "select 1 from signals where project_id = $1 and kind = 'error' limit 1",
      [project.id],
    );
    return { rows: found.rows, setup: asked.rows[0]?.id ?? null, told: errors.rowCount! > 0 };
  });
  // Read at the code host only when it matters.
  const tracker = (await deps.tracker?.(project.id)) ?? null;
  const paths = site && (!told || tracker) ? await deps.paths(project.id).catch(() => null) : null;
  return {
    packages: await packagesRead(deps, person.id, project.id),
    live: Boolean(site),
    lookedAt: site?.lookedAt?.toISOString() ?? null,
    reports: told || paths === null || paths.includes(REPORTER),
    tracker: tracker && { ...tracker, ready: paths === null || paths.includes(TRACKER) },
    setupSpec: setup,
    signals: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      message: row.message,
      path: row.path,
      count: row.count + (deps.memory.seen.get(`${project.id} ${row.fingerprint}`)?.more ?? 0),
      state: row.state,
      returned: row.returned,
      spec:
        row.spec_id && row.number
          ? {
              id: row.spec_id,
              number: row.number,
              title: row.title!,
              online: row.state === 'fixed',
              accepted: row.spec_state === 'on_staging',
            }
          : null,
      firstAt: row.first_at.toISOString(),
      lastAt: row.last_at.toISOString(),
    })),
  };
}

async function signalOf(deps: SignalsDeps, person: Person, slug: string, id: string) {
  const project = await findProject(deps.db, person.id, slug);
  const row = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<SignalRow>(
      'select * from signals where project_id = $1 and id::text = $2',
      [project.id, id],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return { project, row };
}

/** The person asks for the repair: their word starts it. */
export async function repairSignal(
  deps: SignalsDeps,
  person: Person,
  slug: string,
  id: string,
  lang: 'fr' | 'en',
  source: 'console' | 'assistant',
): Promise<{ spec: string }> {
  const { project } = await signalOf(deps, person, slug, id);
  return inOrder(project.id, async () => {
    const { row } = await signalOf(deps, person, slug, id);
    if (row.state === 'fixing' && row.spec_id) return { spec: row.spec_id };
    if (row.state === 'fixed') throw new AppError('signal_closed', 409);
    const spec = await deps.ask(person, slug, repairRequest(row, lang), source);
    await repairing(deps, row.id, spec.id);
    deps.onMoved?.(project.id);
    return { spec: spec.id };
  });
}

/** The person lives with it: counted, no longer told. */
export async function ignoreSignal(
  deps: SignalsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<void> {
  const { project } = await signalOf(deps, person, slug, id);
  await inOrder(project.id, async () => {
    const { row } = await signalOf(deps, person, slug, id);
    // A repair under way is refused where it is read: on its spec.
    if (row.state !== 'open') throw new AppError('signal_closed', 409);
    await withSystem(deps.db, (c) =>
      c.query("update signals set state = 'ignored', since = $2 where id = $1", [
        row.id,
        nowOf(deps),
      ]),
    );
    await journal(deps, row, person.login, 'signal.ignored');
  });
  deps.onMoved?.(project.id);
}

/** An older project learns to tell its errors, in a spec, once (C15). */
export async function askSetup(
  deps: SignalsDeps,
  person: Person,
  slug: string,
  lang: 'fr' | 'en',
  source: 'console' | 'assistant',
): Promise<{ spec: string }> {
  const project = await findProject(deps.db, person.id, slug);
  return inOrder(project.id, async () => {
    const read = await readSignals(deps, person, slug);
    if (read.setupSpec) return { spec: read.setupSpec };
    const paths = await deps.paths(project.id);
    if (paths?.includes(REPORTER) && (!read.tracker || paths.includes(TRACKER)))
      throw new AppError('signals_ready', 409);
    const spec = await deps.ask(person, slug, setupRequest(lang), source);
    await withSystem(deps.db, (c) =>
      c.query(
        `insert into signal_setups (project_id, account_id, spec_id) values ($1, $2, $3)
         on conflict (project_id) do update set spec_id = excluded.spec_id`,
        [project.id, person.id, spec.id],
      ),
    );
    deps.onMoved?.(project.id);
    return { spec: spec.id };
  });
}

/** Whether something is broken or unsafe online, and nobody has repaired or set it aside (074, 075). */
export async function faultyNow(deps: Pick<SignalsDeps, 'db'>, projectId: string) {
  return withSystem(deps.db, async (c) => {
    const found = await c.query(
      `select 1 from signals where project_id = $1 and kind in ('down', 'error', 'package')
         and state in ('open', 'fixing') limit 1`,
      [projectId],
    );
    return found.rowCount! > 0;
  });
}

/** The signals that wait for the person's word, for « À décider ». */
export async function openSignals(deps: Pick<SignalsDeps, 'db'>, accountId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<
      Pick<SignalRow, 'id' | 'kind' | 'message' | 'path' | 'since'> & { slug: string; name: string }
    >(
      `select g.id, g.kind, g.message, g.path, g.since, p.slug, p.name
       from signals g join projects p on p.id = g.project_id
       where g.account_id = $1 and g.state = 'open' and g.kind <> 'old' order by g.since`,
      [accountId],
    );
    return found.rows;
  });
}

const FAULTS: Measure = {
  key: 'faults',
  name: { fr: 'Pannes rencontrées en ligne', en: 'Faults met online' },
  unit: 'count',
  better: 'down',
};

/** The faults of a period, as a measure (spec 041); no figure where Pono cannot know. */
export const signalMeasures = (deps: Pick<SignalsDeps, 'db' | 'now'>) => ({
  measures: [FAULTS],
  async read(
    projectId: string,
    periods: Record<'now' | 'before', { from: Date; to: Date }>,
    paths: readonly string[] | null,
  ) {
    const counts = await withSystem(deps.db, async (c) => {
      const found = await c.query<{ now: number; before: number }>(
        `select count(*) filter (where first_at >= $2 and first_at < $3)::int as now,
           count(*) filter (where first_at >= $4 and first_at < $2)::int as before
         from signals where project_id = $1 and kind in ('down', 'error')`,
        [projectId, periods.now.from, periods.now.to, periods.before.from],
      );
      return found.rows[0]!;
    });
    // An application that does not tell its errors has none to count; the old ones are forgotten.
    const told = paths?.includes(REPORTER) ?? false;
    const kept = +periods.now.to - KEPT_DAYS * 86_400_000;
    return {
      now: { faults: told || counts.now ? counts.now : null },
      before: { faults: told && +periods.before.from >= kept ? counts.before : null },
    };
  },
});
