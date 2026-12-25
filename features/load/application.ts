import {
  langOf,
  LoadChange,
  type LoadResponse,
  type LoadRung,
  type StepLevel,
} from '@pono/contracts';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  DEFAULT_VISITORS,
  heldOf,
  pagesOf,
  repairRequest,
  RUNG_MS,
  rungOf,
  RUNGS,
  THINK_MS,
  type Hit,
} from './domain.ts';

interface Person {
  id: string;
  login: string;
}
export interface LoadDeps {
  db: Database;
  /** The address of the test release; null while there is none. Never the one everyone sees. */
  address: (projectId: string) => Promise<string | null>;
  /** Opens a public page, never following a redirect; throws when nothing answers. */
  open: (url: string) => Promise<{ status: number; text: () => Promise<string> }>;
  level: (projectId: string) => Promise<StepLevel>;
  /** Proposes the repair: how it starts follows the autonomy of the project. */
  propose: (
    person: Person,
    slug: string,
    input: { title: string; request: string; criteria: string[] },
  ) => Promise<{ id: string }>;
  onFailure?: (code: string, error: unknown) => void;
  /** Time, for the tests. */
  now?: () => number;
  pause?: (ms: number) => Promise<void>;
}

/** Trials going on, by project: whoever waits for the end is told from here. */
const going = new Map<string, Promise<void>>();
const AT_ONCE = 2;
const KEPT = 20;
const SHOWN = 5;

interface RunRow {
  id: string;
  source: 'person' | 'release';
  state: 'running' | 'done' | 'failed';
  failure: string | null;
  wanted: number;
  held: number | null;
  pages: string[];
  rungs: LoadRung[];
  fix_spec: string | null;
  created_at: Date;
}

async function view(deps: LoadDeps, projectId: string): Promise<LoadResponse> {
  const address = await deps.address(projectId);
  return withSystem(deps.db, async (c) => {
    const kept = await c.query<{ visitors: number }>(
      'select visitors from load_settings where project_id = $1',
      [projectId],
    );
    const runs = await c.query<RunRow>(
      'select * from load_runs where project_id = $1 order by created_at desc limit $2',
      [projectId, SHOWN],
    );
    return {
      ready: address !== null,
      visitors: kept.rows[0]?.visitors ?? DEFAULT_VISITORS,
      runs: runs.rows.map((r) => ({
        id: r.id,
        source: r.source,
        state: r.state,
        failure: r.failure,
        wanted: r.wanted,
        held: r.held,
        pages: r.pages,
        rungs: r.rungs,
        spec: r.fix_spec,
        at: r.created_at.toISOString(),
      })),
    };
  });
}

/** What the project must hold, and its last trials. `wait`: answers at the end of the one going on. */
export async function readLoad(
  deps: LoadDeps,
  person: Pick<Person, 'id'>,
  slug: string,
  wait = false,
): Promise<LoadResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const end = going.get(project.id);
  // Under a minute: what stands between the browser and Pono may cut a longer answer.
  if (wait && end) {
    let late: NodeJS.Timeout | undefined;
    await Promise.race([end, new Promise((r) => (late = setTimeout(r, 25_000)))]);
    clearTimeout(late);
  }
  return view(deps, project.id);
}

/** How many visitors at once the person wants held. */
export async function setLoad(
  deps: LoadDeps,
  person: Person,
  slug: string,
  input: unknown,
): Promise<LoadResponse> {
  const parsed = LoadChange.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_load', 400);
  const project = await findProject(deps.db, person.id, slug);
  await withAccount(deps.db, person.id, async (c) => {
    await c.query(
      `insert into load_settings (project_id, account_id, visitors) values ($1, $2, $3)
       on conflict (project_id) do update set visitors = excluded.visitors, updated_at = now()`,
      [project.id, person.id, parsed.data.visitors],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'load.changed',
      subject: project.slug,
      data: parsed.data,
    });
  });
  return view(deps, project.id);
}

/** The person asks for a trial of the test release. It goes on after the answer. */
export async function startLoad(
  deps: LoadDeps,
  person: Person,
  slug: string,
): Promise<LoadResponse> {
  const project = await findProject(deps.db, person.id, slug);
  await begin(deps, { projectId: project.id, accountId: person.id }, 'person');
  return view(deps, project.id);
}

/** A new test release answers: a trial starts when the project asks for one (`warn`, `block`). */
export async function testReleased(
  deps: LoadDeps,
  at: { projectId: string; accountId: string },
): Promise<void> {
  if ((await deps.level(at.projectId)) === 'off') return;
  await begin(deps, at, 'release').catch((error: unknown) => {
    // One is going on already: its answer is recent enough.
    if (!(error instanceof AppError)) throw error;
  });
}

async function begin(
  deps: LoadDeps,
  at: { projectId: string; accountId: string },
  source: RunRow['source'],
): Promise<void> {
  if (going.has(at.projectId)) throw new AppError('load_running', 409);
  if (going.size >= AT_ONCE) throw new AppError('load_busy', 409);
  let ended = () => {};
  // Taken before the first question to the database: two clicks never start two trials.
  going.set(at.projectId, new Promise<void>((resolve) => (ended = resolve)));
  const over = () => {
    going.delete(at.projectId);
    ended();
  };
  try {
    const address = await deps.address(at.projectId);
    if (!address) throw new AppError('load_no_release', 409);
    const run = await withSystem(deps.db, async (c) => {
      const made = await c.query<{ id: string; wanted: number }>(
        `insert into load_runs (project_id, account_id, source, wanted)
         values ($1, $2, $3, coalesce((select visitors from load_settings where project_id = $1), $4))
         returning id, wanted`,
        [at.projectId, at.accountId, source, DEFAULT_VISITORS],
      );
      await c.query(
        `delete from load_runs where project_id = $1 and id not in
           (select id from load_runs where project_id = $1 order by created_at desc limit $2)`,
        [at.projectId, KEPT],
      );
      return made.rows[0]!;
    });
    void trial(deps, at, run, address)
      .catch(async (error: unknown) => {
        deps.onFailure?.('load_failed', error);
        await finish(deps, run.id, { failure: 'load_interrupted' }).catch(() => undefined);
      })
      .finally(over);
  } catch (error) {
    over();
    throw error;
  }
}

async function trial(
  deps: LoadDeps,
  at: { projectId: string; accountId: string },
  run: { id: string; wanted: number },
  address: string,
): Promise<void> {
  const now = deps.now ?? (() => performance.now());
  const pause = deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const hit = async (url: string): Promise<Hit> => {
    const from = now();
    const status = await deps.open(url).then(
      (r) => r.status,
      () => null,
    );
    return { status, ms: now() - from };
  };
  // Opened once first: a first start after a rest says nothing of many visitors.
  const home = await deps.open(address).catch(() => null);
  if (!home || home.status >= 400) return finish(deps, run.id, { failure: 'load_no_answer' });
  const pages: string[] = ['/'];
  for (const path of pagesOf(await home.text(), address).slice(1)) {
    const { status } = await hit(new URL(path, address).href);
    if (status !== null && status < 400) pages.push(path);
  }
  const rungs: LoadRung[] = [];
  for (const visitors of RUNGS) {
    const until = now() + RUNG_MS;
    const hits: Hit[] = [];
    await Promise.all(
      Array.from({ length: visitors }, async (_, i) => {
        // Not all at the same instant: people never are.
        await pause((THINK_MS * i) / visitors);
        for (let n = i; now() < until; n += 1) {
          hits.push(await hit(new URL(pages[n % pages.length]!, address).href));
          await pause(THINK_MS);
        }
      }),
    );
    rungs.push(rungOf(visitors, hits));
    if (!rungs.at(-1)!.held) break;
  }
  const held = heldOf(rungs);
  await finish(deps, run.id, { held, pages, rungs });
  // Refused by the host itself: its plan is the limit, no code repairs that.
  const last = rungs.at(-1)!;
  if (
    held < run.wanted &&
    last.limited * 2 <= last.failed &&
    (await deps.level(at.projectId)) === 'block'
  )
    await repair(deps, at, { ...run, held, pages, rungs });
}

async function finish(
  deps: LoadDeps,
  id: string,
  end: { failure: string } | { held: number; pages: string[]; rungs: LoadRung[] },
): Promise<void> {
  await withSystem(deps.db, async (c) => {
    const failed = 'failure' in end;
    const done = await c.query<{ account_id: string; slug: string; wanted: number }>(
      `update load_runs r set state = $2, failure = $3, held = $4, pages = $5, rungs = $6, ended_at = now()
       from projects p where r.id = $1 and r.state = 'running' and p.id = r.project_id
       returning r.account_id, p.slug, r.wanted`,
      [
        id,
        failed ? 'failed' : 'done',
        failed ? end.failure : null,
        failed ? null : end.held,
        failed ? [] : end.pages,
        JSON.stringify(failed ? [] : end.rungs),
      ],
    );
    const row = done.rows[0];
    if (!row) return;
    await recordJournal(c, {
      accountId: row.account_id,
      actor: 'pono',
      kind: failed ? 'load.failed' : 'load.done',
      subject: row.slug,
      data: failed ? { code: end.failure } : { held: end.held, wanted: row.wanted },
    });
  });
}

/** Proposes the repair, unless the one proposed before is still open. */
async function repair(
  deps: LoadDeps,
  at: { projectId: string; accountId: string },
  run: { id: string; wanted: number; held: number; pages: string[]; rungs: LoadRung[] },
): Promise<void> {
  const known = await withSystem(deps.db, async (c) => {
    const found = await c.query<{
      login: string;
      slug: string;
      words: string | null;
      open: string | null;
    }>(
      `select a.login, p.slug,
         (select request from specs where project_id = p.id order by created_at desc limit 1) as words,
         (select s.id from load_runs r join specs s on s.id = r.fix_spec
          where r.project_id = p.id and s.state not in ('on_staging', 'abandoned') limit 1) as open
       from projects p join accounts a on a.id = p.account_id where p.id = $1`,
      [at.projectId],
    );
    return found.rows[0];
  });
  if (!known) return;
  const spec =
    known.open ??
    (
      await deps.propose(
        { id: at.accountId, login: known.login },
        known.slug,
        repairRequest(run, langOf(known.words ?? '')),
      )
    ).id;
  await withSystem(deps.db, (c) =>
    c.query('update load_runs set fix_spec = $2 where id = $1', [run.id, spec]),
  );
}

/** Before the release for everyone: the last trial of the test release, when the project asks for one. */
export async function loadFinding(
  deps: Pick<LoadDeps, 'db' | 'level'>,
  projectId: string,
): Promise<{ held: number; wanted: number } | null> {
  if ((await deps.level(projectId)) === 'off') return null;
  return withSystem(deps.db, async (c) => {
    const found = await c.query<{ held: number; wanted: number }>(
      `select held, wanted from load_runs where project_id = $1 and state = 'done'
       order by created_at desc limit 1`,
      [projectId],
    );
    return found.rows[0] ?? null;
  });
}

/** Pono starts again: what was going on is over, and said so. */
export async function closeLoads(deps: Pick<LoadDeps, 'db'>): Promise<number> {
  const closed = await withSystem(deps.db, (c) =>
    c.query(
      "update load_runs set state = 'failed', failure = 'load_interrupted', ended_at = now() where state = 'running'",
    ),
  );
  return closed.rowCount ?? 0;
}
