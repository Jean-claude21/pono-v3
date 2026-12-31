import { createHash, timingSafeEqual } from 'node:crypto';
import {
  NewBell,
  WakeSources,
  type ArrivalOutcome,
  type ArrivalReason,
  type WakeUpsResponse,
} from '@pono/contracts';
import { AppError, createQueue, recordJournal, withAccount, withSystem } from '@pono/platform';
import { findProject } from '@pono/projects';
import { nextHour } from '@pono/signals';
import {
  bellRequest,
  issueAnswer,
  issueKept,
  issueRequest,
  KEPT_DAYS,
  LABEL,
  MAX_ARRIVALS,
  MAX_BELLS,
  MAX_CARDS,
  PER_HOUR,
  PER_MINUTE,
  remarkPrompt,
  rungOf,
  sort,
  wantsOf,
  wordFor,
  type Facts,
} from './domain.ts';
import type { BellsDeps, CodeArrival, Person } from './ports.ts';

interface ArrivalRow {
  id: string;
  project_id: string;
  account_id: string;
  source: 'issue' | 'remark' | 'bell';
  bell_id: string | null;
  fingerprint: string;
  title: string;
  detail: string | null;
  url: string | null;
  author: string | null;
  count: number;
  outcome: ArrivalOutcome;
  reason: ArrivalReason;
  spec_id: string | null;
  seen_at: Date | null;
  first_at: Date;
  last_at: Date;
  since: Date;
}
interface BellRow {
  id: string;
  project_id: string;
  account_id: string;
  name: string;
  ask: string;
  level: NewBell['level'];
  paused: boolean;
  rang_at: Date | null;
}
interface Project {
  id: string;
  accountId: string;
}

const HOUR = 3_600_000;
/** A spec that still holds its arrival: the same thing again joins it. */
const LIVE = "s.state not in ('on_staging', 'abandoned')";
const nowOf = (deps: Pick<BellsDeps, 'now'>) => deps.now?.() ?? new Date();
/** The same thing told twice at once makes one card. */
const inOrder = createQueue();

/* ---- what comes in ---- */

type Coming = Pick<
  ArrivalRow,
  'source' | 'bell_id' | 'fingerprint' | 'title' | 'detail' | 'url' | 'author'
> &
  Pick<Facts, 'may' | 'wants'>;

/** Writes what came and does what the sorting says. */
async function take(deps: BellsDeps, project: Project, coming: Coming): Promise<void> {
  await inOrder(project.id, async () => {
    const now = nowOf(deps);
    const kept = await withSystem(deps.db, async (c) => {
      const found = await c.query<ArrivalRow & { live: boolean }>(
        `select a.*, coalesce(${LIVE}, false) as live from arrivals a
         left join specs s on s.id = a.spec_id where a.project_id = $1 and a.fingerprint = $2`,
        [project.id, coming.fingerprint],
      );
      const before = found.rows[0];
      const cards = await c.query<{ n: number }>(
        `select count(*)::int as n from arrivals a join specs s on s.id = a.spec_id
         where a.project_id = $1 and a.outcome = 'card' and ${LIVE}`,
        [project.id],
      );
      const sorted = sort({
        may: coming.may,
        wants: coming.wants,
        cards: cards.rows[0]!.n,
        open: Boolean(
          before &&
          (before.live ||
            before.outcome === 'waiting' ||
            (before.outcome === 'told' && !before.seen_at)),
        ),
      });
      if (!sorted) {
        // An issue told again is the same issue: only a bell rings several times.
        await c.query(
          `update arrivals set count = count + (source = 'bell')::int, last_at = $2 where id = $1`,
          [before!.id, now],
        );
        return null;
      }
      // Waiting until its spec exists: cut there, it takes its place at the next one.
      const outcome = sorted.outcome === 'card' ? 'waiting' : sorted.outcome;
      const written = await c.query<ArrivalRow>(
        `insert into arrivals (project_id, account_id, source, bell_id, fingerprint, title, detail,
           url, author, outcome, reason, first_at, last_at, since)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12, $12)
         on conflict (project_id, fingerprint) do update set
           count = arrivals.count + (arrivals.source = 'bell')::int,
           title = excluded.title, detail = excluded.detail, bell_id = excluded.bell_id,
           outcome = excluded.outcome, reason = excluded.reason, last_at = excluded.last_at,
           since = excluded.since, spec_id = null, seen_at = null
         returning *`,
        [
          project.id,
          project.accountId,
          coming.source,
          coming.bell_id,
          coming.fingerprint,
          coming.title,
          coming.detail,
          coming.url,
          coming.author,
          outcome,
          sorted.reason,
          now,
        ],
      );
      return { row: written.rows[0]!, card: sorted.outcome === 'card' };
    });
    await pruneArrivals(deps);
    if (kept?.card) await makeCard(deps, kept.row);
    else if (kept?.row.outcome === 'told') await tell(deps, kept.row);
  });
  deps.onMoved?.(project.id);
}

const tell = (deps: BellsDeps, row: Pick<ArrivalRow, 'id' | 'account_id'>) =>
  deps
    .onWaiting?.({ accountId: row.account_id, arrivalId: row.id })
    .catch((error: unknown) => deps.onFailure?.('bell_notice', error));

const settle = (
  deps: BellsDeps,
  id: string,
  outcome: ArrivalOutcome,
  reason: ArrivalReason,
  specId: string | null = null,
) =>
  withSystem(deps.db, (c) =>
    c.query(
      `update arrivals set outcome = $2, reason = $3, spec_id = $4, since = $5, seen_at = null
       where id = $1`,
      [id, outcome, reason, specId, nowOf(deps)],
    ),
  );

/** A spec that waits for the person; when none can be proposed, they are told instead. */
async function makeCard(
  deps: BellsDeps,
  row: ArrivalRow,
  asked = false,
): Promise<{ id: string; number: string } | null> {
  const { project, bell } = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ slug: string; login: string; repository: string | null }>(
      `select p.slug, a.login, r.external_id as repository
       from projects p join accounts a on a.id = p.account_id
       left join project_resources r on r.project_id = p.id and r.step = 'repository'
       where p.id = $1`,
      [row.project_id],
    );
    const rung = await c.query<BellRow>('select * from bells where id = $1', [row.bell_id]);
    return { project: found.rows[0], bell: rung.rows[0] };
  });
  if (!project) return null;
  if (row.source === 'bell' && !bell) {
    await settle(deps, row.id, 'noted', 'over');
    return null;
  }
  // What the person asks for themselves is not held by how far Pono goes alone.
  if (!asked && row.source === 'issue' && (await deps.level(row.project_id)) === 'signal') {
    await settle(deps, row.id, 'told', 'level');
    await tell(deps, row);
    return null;
  }
  const number = Number(row.fingerprint.split(':')[1]);
  try {
    const spec = await deps.propose(
      { id: row.account_id, login: project.login },
      project.slug,
      bell ? bellRequest(bell, row) : issueRequest(number, row.url, row),
      bell ? 'bell' : 'issue',
      bell ? (bell.level === 'build' ? 'build' : 'propose') : null,
    );
    await settle(deps, row.id, 'card', 'work', spec.id);
    await withSystem(deps.db, (c) =>
      recordJournal(c, {
        accountId: row.account_id,
        actor: 'pono',
        kind: 'arrival.card',
        subject: project.slug,
        data: { source: row.source, spec: spec.number },
      }),
    );
    if (!bell && project.repository) {
      const url = `${deps.publicUrl.replace(/\/$/, '')}/projects/${project.slug}/specs/${spec.id}`;
      // Without the right to answer, the card is there all the same.
      await deps.code
        ?.answer(
          project.repository,
          number,
          issueAnswer(`${row.title} ${row.detail ?? ''}`, { number: spec.number, url }),
        )
        .catch((error) => deps.onFailure?.('issue_answer', error));
    }
    return spec;
  } catch (error) {
    if (!(error instanceof AppError)) deps.onFailure?.('bell_propose', error);
    await settle(deps, row.id, 'told', 'no_agent');
    await tell(deps, row);
    if (asked) throw error;
    return null;
  }
}

/** A verified delivery of the code host, in Pono's words. */
export async function codeArrived(deps: BellsDeps, event: CodeArrival): Promise<void> {
  const { code } = deps;
  if (!code) return;
  if (event.kind === 'issue' && event.action === 'labelled' && event.label?.toLowerCase() !== LABEL)
    return;
  const text =
    event.kind === 'remark' ? (event.asks ? event.body.trim() : wordFor(event.body)) : null;
  // Two people talking on a pull request are not talking to Pono.
  if (event.kind === 'remark' && text === null) return;
  const project = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; accountId: string; on: boolean }>(
      `select p.id, p.account_id as "accountId",
         coalesce(case when $2 then w.issues else w.remarks end, true) as on
       from projects p join project_resources r on r.project_id = p.id and r.step = 'repository'
       left join wake_sources w on w.project_id = p.id where r.external_id = $1`,
      [event.fullName, event.kind === 'issue'],
    );
    return found.rows[0];
  });
  if (!project?.on) return;
  if (event.kind === 'remark') return remarked(deps, project, event, text ?? '');
  const fingerprint = `issue:${event.number}`;
  if (event.action === 'closed') {
    // What still waits for a place, or to be seen, has nothing left to say.
    await inOrder(project.id, () =>
      withSystem(deps.db, (c) =>
        c.query(
          `update arrivals set outcome = 'noted', reason = 'over', since = $3
           where project_id = $1 and fingerprint = $2
             and (outcome = 'waiting' or (outcome = 'told' and seen_at is null))`,
          [project.id, fingerprint, nowOf(deps)],
        ),
      ),
    );
    deps.onMoved?.(project.id);
    return;
  }
  await take(deps, project, {
    source: 'issue',
    bell_id: null,
    fingerprint,
    ...issueKept(event),
    url: event.url,
    author: event.by,
    may: await code.mayWrite(event.fullName, event.by),
    wants: 'work',
  });
}

async function remarked(
  deps: BellsDeps,
  project: Project,
  event: Extract<CodeArrival, { kind: 'remark' }>,
  text: string,
): Promise<void> {
  const may = await deps.code!.mayWrite(event.fullName, event.by);
  const now = nowOf(deps);
  // The same delivery twice is one remark, whatever became of it.
  const id = await withSystem(deps.db, async (c) => {
    const added = await c.query<{ id: string }>(
      `insert into arrivals (project_id, account_id, source, fingerprint, title, detail, url,
         author, outcome, reason, first_at, last_at, since)
       values ($1, $2, 'remark', $3, $4, $5, $6, $7, 'noted', $8, $9, $9, $9)
       on conflict (project_id, fingerprint) do nothing returning id`,
      [
        project.id,
        project.accountId,
        `remark:${event.id}`,
        `#${event.number}`,
        issueKept({ ...event, title: '', body: text }).detail,
        event.url,
        event.by,
        may ? 'over' : 'stranger',
        now,
      ],
    );
    return added.rows[0]?.id;
  });
  if (id && may) {
    const lines = event.review
      ? await deps
          .code!.lines(event.fullName, event.number, event.review)
          .catch((error: unknown) => {
            deps.onFailure?.('remark_lines', error);
            return [];
          })
      : [];
    if (text || lines.length) {
      const told = await deps.remark({
        fullName: event.fullName,
        prNumber: event.number,
        text: remarkPrompt({ author: event.by, url: event.url, body: text, lines }),
        by: event.by,
      });
      if (told) await settle(deps, id, 'agent', 'work', told.specId);
    }
  }
  deps.onMoved?.(project.id);
}

/* ---- the bells ---- */

const passOf = (deps: Pick<BellsDeps, 'pass'>, id: string) => deps.pass(`bell:${id}`);
const addressOf = (deps: BellsDeps, id: string) =>
  `${deps.publicUrl.replace(/\/$/, '')}/webhooks/bells/${id}/${passOf(deps, id)}`;

function tooMany(
  counts: Map<string, { from: number; count: number }>,
  id: string,
  now: number,
  span: number,
  most: number,
): boolean {
  const known = counts.get(id);
  if (!known || now - known.from >= span) {
    counts.set(id, { from: now, count: 1 });
    return false;
  }
  known.count += 1;
  return known.count > most;
}

/** A tool rang. A false address, a paused bell and a ring already heard never wake the database. */
export async function ring(
  deps: BellsDeps,
  id: string,
  pass: string,
  body: string,
  type: string,
): Promise<'ok' | 'refused' | 'slow'> {
  const right = Buffer.from(passOf(deps, id));
  const given = Buffer.from(pass);
  if (right.length !== given.length || !timingSafeEqual(right, given)) return 'refused';
  const { memory } = deps;
  const now = +nowOf(deps);
  if (tooMany(memory.minutes, id, now, 60_000, PER_MINUTE)) return 'slow';
  const quiet = memory.quiet.get(id);
  if (quiet && quiet.until > now) return quiet.gone ? 'refused' : 'ok';
  const said = rungOf(body, type);
  const hash = createHash('sha256').update(said.same).digest('hex').slice(0, 32);
  const key = `${id} ${hash}`;
  const known = memory.rung.get(key);
  if (known) {
    known.more += 1;
    return 'ok';
  }
  if (tooMany(memory.hours, id, now, HOUR, PER_HOUR)) return 'slow';
  const fingerprint = `bell:${id}:${hash}`;
  const heard = { projectId: '', bellId: id, fingerprint, more: 0 };
  memory.rung.set(key, heard);
  try {
    const bell = await withSystem(deps.db, async (c) => {
      const found = await c.query<BellRow>(
        'update bells set rang_at = case when paused then rang_at else $2 end where id = $1 returning *',
        [id, new Date(now)],
      );
      return found.rows[0];
    });
    if (!bell || bell.paused) {
      memory.rung.delete(key);
      memory.quiet.set(id, { until: now + HOUR, gone: !bell });
      return bell ? 'ok' : 'refused';
    }
    heard.projectId = bell.project_id;
    deps.wakeAt?.(nextHour(new Date(now)));
    await take(
      deps,
      { id: bell.project_id, accountId: bell.account_id },
      {
        source: 'bell',
        bell_id: id,
        fingerprint,
        title: said.title,
        detail: said.detail,
        url: null,
        author: null,
        may: true,
        wants: wantsOf(bell.level),
      },
    );
    return 'ok';
  } catch (error) {
    memory.rung.delete(key);
    throw error;
  }
}

/** Writes how often the same thing rang meanwhile, then hears it anew. */
async function forget(
  deps: BellsDeps,
  which: (one: { projectId: string; bellId: string }) => boolean,
): Promise<void> {
  const now = nowOf(deps);
  const gone = [...deps.memory.rung].filter(([, one]) => which(one));
  for (const [key] of gone) deps.memory.rung.delete(key);
  const heard = gone.map(([, one]) => one).filter((one) => one.more > 0);
  if (!heard.length) return;
  await withSystem(deps.db, async (c) => {
    for (const one of heard) {
      await c.query(
        'update arrivals set count = count + $3, last_at = $4 where project_id = $1 and fingerprint = $2',
        [one.projectId, one.fingerprint, one.more, now],
      );
      await c.query('update bells set rang_at = $2 where id = $1', [one.bellId, now]);
    }
  });
  for (const id of new Set(heard.map((one) => one.projectId))) deps.onMoved?.(id);
}

/** At the hour: writes what was counted meanwhile, then listens anew. */
export async function tally(deps: BellsDeps): Promise<null> {
  const { memory } = deps;
  const now = nowOf(deps);
  for (const counts of [memory.minutes, memory.hours])
    for (const [id, one] of counts) if (+now - one.from >= HOUR) counts.delete(id);
  for (const [id, one] of memory.quiet) if (one.until <= +now) memory.quiet.delete(id);
  await forget(deps, () => true);
  return null;
}

/** A spec ended, or Pono may go further: what waited for a place takes it, the oldest first. */
export async function bellsSettled(deps: BellsDeps, projectId: string): Promise<void> {
  // What comes again after its spec ended is a new thing.
  await forget(deps, (one) => one.projectId === projectId);
  await inOrder(projectId, async () => {
    const rows = await withSystem(deps.db, async (c) => {
      const found = await c.query<ArrivalRow>(
        `select * from arrivals where project_id = $1 and outcome = 'waiting' order by first_at
         limit greatest(0, $2 - (select count(*) from arrivals a join specs s on s.id = a.spec_id
           where a.project_id = $1 and a.outcome = 'card' and ${LIVE}))`,
        [projectId, MAX_CARDS],
      );
      return found.rows;
    });
    for (const row of rows) await makeCard(deps, row);
    if (rows.length) deps.onMoved?.(projectId);
  });
}

/** Old arrivals go, at most once a day: when something comes, or with the journal's own cleaning. */
export async function pruneArrivals(deps: BellsDeps): Promise<void> {
  const now = +nowOf(deps);
  if (now - deps.memory.prunedAt < 24 * HOUR) return;
  deps.memory.prunedAt = now;
  await withSystem(deps.db, (c) =>
    c.query(
      `delete from arrivals where id in (
         select a.id from (select id, spec_id, outcome, last_at,
             row_number() over (partition by project_id order by last_at desc) as place
           from arrivals) a left join specs s on s.id = a.spec_id
         where a.outcome <> 'waiting' and not coalesce(${LIVE}, false)
           and (a.last_at < $1 or a.place > $2))`,
      [new Date(now - KEPT_DAYS * 24 * HOUR), MAX_ARRIVALS],
    ),
  );
}

/* ---- the person ---- */

const LISTED = 20;

export async function readWakeUps(
  deps: BellsDeps,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<WakeUpsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  return withAccount(deps.db, person.id, async (c) => {
    const sources = await c.query<WakeSources>(
      'select issues, remarks from wake_sources where project_id = $1',
      [project.id],
    );
    const bells = await c.query<BellRow>(
      'select * from bells where project_id = $1 order by created_at',
      [project.id],
    );
    const arrivals = await c.query<
      ArrivalRow & { bell: string | null; number: string | null; state: string | null }
    >(
      `select a.*, b.name as bell, s.number, s.state from arrivals a
       left join bells b on b.id = a.bell_id left join specs s on s.id = a.spec_id
       where a.project_id = $1 order by a.last_at desc limit $2`,
      [project.id, LISTED],
    );
    const more = (row: ArrivalRow) =>
      [...deps.memory.rung.values()].find(
        (one) => one.projectId === project.id && one.fingerprint === row.fingerprint,
      )?.more ?? 0;
    return {
      sources: deps.code ? (sources.rows[0] ?? { issues: true, remarks: true }) : null,
      bells: bells.rows.map((b) => ({
        id: b.id,
        name: b.name,
        ask: b.ask,
        level: b.level,
        paused: b.paused,
        address: addressOf(deps, b.id),
        rangAt: b.rang_at?.toISOString() ?? null,
      })),
      arrivals: arrivals.rows.map((a) => ({
        id: a.id,
        source: a.source,
        bell: a.bell,
        title: a.title,
        detail: a.detail,
        url: a.url,
        author: a.author,
        count: a.count + more(a),
        outcome: a.outcome,
        reason: a.reason,
        waits: a.outcome === 'told' && !a.seen_at,
        spec:
          a.spec_id && a.number && a.state
            ? { id: a.spec_id, number: a.number, state: a.state }
            : null,
        firstAt: a.first_at.toISOString(),
        lastAt: a.last_at.toISOString(),
      })),
    };
  });
}

export async function listenTo(
  deps: BellsDeps,
  person: Person,
  slug: string,
  input: unknown,
): Promise<void> {
  const wanted = WakeSources.partial().safeParse(input);
  if (!wanted.success) throw new AppError('invalid_bell', 400);
  const project = await findProject(deps.db, person.id, slug);
  await withAccount(deps.db, person.id, async (c) => {
    await c.query(
      `insert into wake_sources (project_id, account_id, issues, remarks)
       values ($1, $2, coalesce($3, true), coalesce($4, true))
       on conflict (project_id) do update set issues = coalesce($3, wake_sources.issues),
         remarks = coalesce($4, wake_sources.remarks), updated_at = now()`,
      [project.id, person.id, wanted.data.issues ?? null, wanted.data.remarks ?? null],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'bell.sources',
      subject: project.slug,
      data: wanted.data,
    });
  });
  deps.onMoved?.(project.id);
}

/** A bell made, or changed in place: its address stays the same. */
export async function writeBell(
  deps: BellsDeps,
  person: Person,
  slug: string,
  input: unknown,
  source: 'console' | 'assistant',
  id?: string,
): Promise<{ id: string; address: string }> {
  const parsed = NewBell.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_bell', 400);
  const { name, ask, level, paused } = parsed.data;
  const project = await findProject(deps.db, person.id, slug);
  const kept = await withAccount(deps.db, person.id, async (c) => {
    // Held, so that two at once count each other.
    await c.query('select 1 from projects where id = $1 for update', [project.id]);
    const written = id
      ? await c.query<{ id: string }>(
          `update bells set name = $3, ask = $4, level = $5, paused = $6
           where project_id = $1 and id::text = $2 returning id`,
          [project.id, id, name, ask, level, paused],
        )
      : await c.query<{ id: string }>(
          `insert into bells (project_id, account_id, name, ask, level, paused)
           select $1, $2, $3, $4, $5, $6
           where (select count(*) from bells where project_id = $1) < $7 returning id`,
          [project.id, person.id, name, ask, level, paused, MAX_BELLS],
        );
    const row = written.rows[0];
    if (!row) throw id ? new AppError('not_found', 404) : new AppError('too_many_bells', 409);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: id ? 'bell.changed' : 'bell.made',
      subject: project.slug,
      data: { level, source, ...(paused ? { paused } : {}) },
    });
    return row.id;
  });
  await hearAgain(deps, kept);
  deps.onMoved?.(project.id);
  return { id: kept, address: addressOf(deps, kept) };
}

/**
 * Where an application tells what people say of it (spec 074): a bell like another, made once, that
 * shows each word to the person. Null once they removed it.
 */
export async function feedbackAddress(
  deps: BellsDeps,
  project: { id: string; accountId: string },
  name: string,
): Promise<string | null> {
  const bell = await withSystem(deps.db, async (c) => {
    // Held: two releases checked at once make one bell.
    const held = await c.query('select 1 from projects where id = $1 for update', [project.id]);
    if (!held.rowCount) return null;
    const door = await c.query<{ bell_id: string | null }>(
      'select bell_id from feedback_doors where project_id = $1',
      [project.id],
    );
    if (door.rows[0]) return door.rows[0].bell_id;
    const made = await c.query<{ id: string }>(
      `insert into bells (project_id, account_id, name, level) values ($1, $2, $3, 'signal') returning id`,
      [project.id, project.accountId, name],
    );
    await c.query(
      'insert into feedback_doors (project_id, account_id, bell_id) values ($1, $2, $3)',
      [project.id, project.accountId, made.rows[0]!.id],
    );
    return made.rows[0]!.id;
  });
  return bell && addressOf(deps, bell);
}

/** Forgets what was known of a bell: its next ring is read with what the person wants now. */
async function hearAgain(deps: BellsDeps, id: string): Promise<void> {
  deps.memory.quiet.delete(id);
  await forget(deps, (one) => one.bellId === id);
}

/** The address was seen by someone else: a new one, and the old one rings no more. */
export async function replaceAddress(
  deps: BellsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<{ id: string; address: string }> {
  const project = await findProject(deps.db, person.id, slug);
  const next = await withAccount(deps.db, person.id, async (c) => {
    const moved = await c.query<{ id: string }>(
      `update bells set id = gen_random_uuid(), rang_at = null
       where project_id = $1 and id::text = $2 returning id`,
      [project.id, id],
    );
    if (!moved.rows[0]) throw new AppError('not_found', 404);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'bell.address',
      subject: project.slug,
      data: {},
    });
    return moved.rows[0].id;
  });
  await hearAgain(deps, id);
  deps.onMoved?.(project.id);
  return { id: next, address: addressOf(deps, next) };
}

export async function removeBell(
  deps: BellsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  await withAccount(deps.db, person.id, async (c) => {
    const gone = await c.query('delete from bells where project_id = $1 and id::text = $2', [
      project.id,
      id,
    ]);
    if (!gone.rowCount) throw new AppError('not_found', 404);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'bell.removed',
      subject: project.slug,
      data: {},
    });
  });
  await hearAgain(deps, id);
  deps.onMoved?.(project.id);
}

/** The person wants a card of what was only noted or told. */
export async function cardOf(
  deps: BellsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<{ spec: string; number: string }> {
  const project = await findProject(deps.db, person.id, slug);
  return inOrder(project.id, async () => {
    const row = await withAccount(deps.db, person.id, async (c) => {
      const found = await c.query<ArrivalRow>(
        'select * from arrivals where project_id = $1 and id::text = $2',
        [project.id, id],
      );
      return found.rows[0];
    });
    if (!row) throw new AppError('not_found', 404);
    if (row.source === 'remark' || !['noted', 'told', 'waiting'].includes(row.outcome))
      throw new AppError('arrival_settled', 409);
    const spec = await makeCard(deps, row, true);
    if (!spec) throw new AppError('arrival_settled', 409);
    deps.onMoved?.(project.id);
    return { spec: spec.id, number: spec.number };
  });
}

export async function arrivalSeen(
  deps: BellsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  const seen = await withAccount(deps.db, person.id, (c) =>
    c.query(
      `update arrivals set seen_at = $3
       where project_id = $1 and id::text = $2 and outcome = 'told' and seen_at is null`,
      [project.id, id, nowOf(deps)],
    ),
  );
  if (!seen.rowCount) throw new AppError('arrival_settled', 409);
  deps.onMoved?.(project.id);
}

/** What only tells the person, for « À décider ». */
export async function openArrivals(deps: Pick<BellsDeps, 'db'>, accountId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{
      id: string;
      subject: string;
      since: Date;
      slug: string;
      name: string;
    }>(
      `select a.id, concat_ws(' · ', b.name, nullif(a.title, '')) as subject, a.since, p.slug, p.name
       from arrivals a join projects p on p.id = a.project_id left join bells b on b.id = a.bell_id
       where a.account_id = $1 and a.outcome = 'told' and a.seen_at is null order by a.since`,
      [accountId],
    );
    return found.rows;
  });
}
