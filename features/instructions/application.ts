import {
  KeepInstruction,
  NewInstruction,
  type InstructionReading,
  type InstructionsResponse,
  type InstructionView,
} from '@pono/contracts';
import { lastReading, nextReading } from '@pono/loops';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  followPrompt,
  follows,
  MAX_TOLD,
  noteOf,
  readAnswer,
  readAtOnce,
  readFollowed,
  readingPrompt,
  requestFrom,
  sameTool,
  sound,
  withWhich,
  stateOf,
  summaryDue,
  toolIn,
  type Lang,
  type Placed,
} from './domain.ts';
import type { InstructionsDeps, Person, ProjectNow } from './ports.ts';

export const MAX_INSTRUCTIONS = 30;

interface Row {
  id: string;
  project_id: string;
  account_id: string;
  said: string;
  lang: Lang;
  written_in: 'console' | 'assistant';
  state: 'reading' | 'unread' | 'asked' | 'kept';
  reading: InstructionReading | null;
  why: string | null;
  answer: number | null;
  level: 'signal' | 'propose' | 'build';
  paused: boolean;
  loop_id: string | null;
  loop_paused?: boolean | null;
  read_at: Date | null;
  asked_at: Date | null;
  last_text: string | null;
  told: string[];
  tries: number;
  waiting_since: Date | null;
  seen_at: Date | null;
  spec_id: string | null;
  created_at: Date;
}
type Owned = Row & { slug: string; login: string };

const nowOf = (deps: Pick<InstructionsDeps, 'now'>) => deps.now?.() ?? new Date();
const answerOf = (row: Pick<Row, 'answer' | 'reading'>) =>
  row.answer === null ? null : (row.reading?.question?.options[row.answer] ?? null);

/** What the tool a sentence names is here: known or a server, linked, used by the project. */
function placed(reading: InstructionReading | null, now: ProjectNow) {
  if (!reading?.tool) return null;
  const known = toolIn(now.tools, reading.tool);
  const kind = known?.kind ?? null;
  const name = known?.name ?? reading.tool;
  const account = now.linked.find((l) =>
    kind ? l.kind === kind : !l.kind && sameTool(l.name, reading.tool!),
  );
  const place: Placed = {
    kind,
    linked: Boolean(account),
    chosen: kind !== null && now.chosen.includes(kind),
  };
  return { name, account, ...place };
}

function view(row: Row, now: ProjectNow): InstructionView {
  const tool = placed(row.reading, now);
  return {
    id: row.id,
    said: row.said,
    state: stateOf(
      { ...row, paused: row.paused || row.loop_paused === true, loop: row.loop_id !== null },
      row.reading,
      tool,
      {
        live: now.live,
        measured: !row.reading?.figure || now.read.includes(row.reading.figure.measure),
      },
    ),
    reading: row.reading,
    why: row.why,
    answer: answerOf(row),
    level: row.level,
    tool: tool ? { name: tool.name, kind: tool.kind } : null,
    follows: row.reading ? follows(row.reading, tool?.kind) : false,
    loopId: row.loop_id,
    last:
      row.read_at && row.last_text ? { at: row.read_at.toISOString(), text: row.last_text } : null,
    waits: row.waiting_since !== null && row.seen_at === null,
    specId: row.spec_id,
    writtenIn: row.written_in,
    createdAt: row.created_at.toISOString(),
  };
}

async function rowsOf(deps: Pick<InstructionsDeps, 'db'>, accountId: string, projectId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<Row>(
      `select i.*, l.paused as loop_paused from instructions i left join loops l on l.id = i.loop_id
       where i.project_id = $1 order by i.created_at desc, i.id`,
      [projectId],
    );
    return found.rows;
  });
}
async function ownRow(deps: InstructionsDeps, person: Person, slug: string, id: string) {
  const project = await findProject(deps.db, person.id, slug);
  const row = /^[0-9a-f-]{36}$/i.test(id)
    ? (await rowsOf(deps, person.id, project.id)).find((r) => r.id === id)
    : undefined;
  if (!row) throw new AppError('not_found', 404);
  return row;
}
const update = (db: Database, id: string, sql: string, values: unknown[] = []) =>
  withSystem(db, (c) => c.query(`update instructions set ${sql} where id = $1`, [id, ...values]));
const journal = (
  deps: InstructionsDeps,
  person: Person,
  kind: string,
  slug: string,
  actor?: string,
) =>
  withSystem(deps.db, (c) =>
    recordJournal(c, {
      accountId: person.id,
      actor: actor ?? person.login,
      kind,
      subject: slug,
      data: {},
    }),
  );

/** The sentences of a project. A sentence whose tool or figure came meanwhile starts here. */
export async function readInstructions(
  deps: InstructionsDeps,
  person: Person,
  slug: string,
): Promise<InstructionsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  let rows = await rowsOf(deps, person.id, project.id);
  if (!rows.length) return { instructions: [] };
  const now = await deps.around(person, slug);
  const started = await Promise.all(rows.map((row) => startLoop(deps, person, slug, row, now)));
  if (started.some(Boolean)) rows = await rowsOf(deps, person.id, project.id);
  return { instructions: rows.map((row) => view(row, now)) };
}

/** A kept sentence on a figure becomes a loop, as soon as the figure can be read. */
async function startLoop(
  deps: InstructionsDeps,
  person: Person,
  slug: string,
  row: Row,
  now: ProjectNow,
): Promise<boolean> {
  const figure = row.reading?.figure;
  if (row.state !== 'kept' || row.paused || row.loop_id || !figure || !now.live) return false;
  if (!now.read.includes(figure.measure)) return false;
  try {
    const { id } = await deps.loops.write(
      person,
      slug,
      { ...figure, ask: '', level: row.level, locale: row.lang },
      row.written_in,
    );
    await update(deps.db, row.id, 'loop_id = $2', [id]);
    return true;
  } catch (error) {
    if (!(error instanceof AppError)) deps.onFailure?.('instruction_loop', error);
    return false;
  }
}

/** Codes that only mean « not now »: the sentence waits, and is read later. */
const LATER = new Set(['work_busy', 'sandbox_busy', 'sandbox_not_running']);

/** Asks the agent to read a sentence; what stops it is kept with the sentence, never lost. */
async function askAgent(
  deps: InstructionsDeps,
  person: Person,
  slug: string,
  row: Pick<Row, 'id' | 'said' | 'lang'>,
  now: ProjectNow,
): Promise<void> {
  try {
    await deps.ask(person, slug, {
      ref: row.id,
      prompt: readingPrompt(row.said, now, row.lang),
    });
    await update(deps.db, row.id, 'why = null');
  } catch (error) {
    const code = error instanceof AppError ? error.code : 'agent_error';
    if (!(error instanceof AppError)) deps.onFailure?.('instruction_ask', error);
    await update(deps.db, row.id, 'why = $2', [LATER.has(code) ? 'busy' : code]);
  }
}

const understood = (reading: InstructionReading | null, now: ProjectNow, lang: Lang) =>
  reading && withWhich(reading, placed(reading, now)?.kind, lang);

/** A sentence is written: read at once when it leaves no doubt, else by the agent. */
export async function sayInstruction(
  deps: InstructionsDeps,
  person: Person,
  slug: string,
  input: unknown,
  { id, reading: given }: { id?: string; reading?: unknown } = {},
): Promise<InstructionView> {
  const parsed = NewInstruction.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_instruction', 400);
  const { said, locale: lang } = parsed.data;
  const project = await findProject(deps.db, person.id, slug);
  const now = await deps.around(person, slug);
  const read =
    given === undefined ? readAtOnce(said, now, lang) : understood(sound(given, now), now, lang);
  if (given !== undefined && !read) throw new AppError('instruction_unsound', 422);
  const before = id ? await ownRow(deps, person, slug, id) : null;
  if (before) await leaveLoop(deps, person, slug, before);
  const state = read ? 'asked' : 'reading';
  const row = await withAccount(deps.db, person.id, async (c) => {
    await c.query('select 1 from projects where id = $1 for update', [project.id]);
    if (before) {
      const changed = await c.query<Row>(
        `update instructions set said = $2, lang = $3, state = $4, reading = $5, why = null,
           answer = null, paused = false, loop_id = null, read_at = null, asked_at = null, last_text = null, told = '[]',
           waiting_since = null, seen_at = null, spec_id = null where id = $1 returning *`,
        [before.id, said, lang, state, read && JSON.stringify(read)],
      );
      return changed.rows[0]!;
    }
    const count = await c.query<{ n: number }>(
      'select count(*)::int as n from instructions where project_id = $1',
      [project.id],
    );
    if (count.rows[0]!.n >= MAX_INSTRUCTIONS) throw new AppError('instructions_full', 409);
    const made = await c.query<Row>(
      `insert into instructions (project_id, account_id, said, lang, written_in, state, reading, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning *`,
      [
        project.id,
        person.id,
        said,
        lang,
        given === undefined ? 'console' : 'assistant',
        state,
        read && JSON.stringify(read),
        nowOf(deps),
      ],
    );
    return made.rows[0]!;
  });
  await journal(deps, person, 'instruction.said', slug);
  if (!read) {
    await askAgent(deps, person, slug, row, now);
    deps.wakeAt?.(nextReading(nowOf(deps)));
  }
  deps.onMoved?.(project.id);
  return view(await ownRow(deps, person, slug, row.id), now);
}
/** Its loop goes, not the sentence with it. */
async function leaveLoop(deps: InstructionsDeps, person: Person, slug: string, row: Row) {
  if (!row.loop_id) return;
  await update(deps.db, row.id, 'loop_id = null');
  await deps.loops.remove(person, slug, row.loop_id).catch((error: unknown) => {
    if (!(error instanceof AppError && error.status === 404)) throw error;
  });
}

/** The person says it is right: from now on Pono holds to it. */
export async function keepInstruction(
  deps: InstructionsDeps,
  person: Person,
  slug: string,
  id: string,
  input: unknown,
): Promise<InstructionView> {
  const parsed = KeepInstruction.safeParse(input ?? {});
  if (!parsed.success) throw new AppError('invalid_instruction', 400);
  const { answer, level } = parsed.data;
  const row = await ownRow(deps, person, slug, id);
  if (!row.reading || row.state === 'reading') throw new AppError('instruction_unread', 409);
  const { question } = row.reading;
  if (question && (answer === null || !question.options[answer]))
    throw new AppError('instruction_answer', 422);
  await update(deps.db, id, "state = 'kept', answer = $2, level = $3", [
    question ? answer : null,
    level,
  ]);
  await journal(deps, person, 'instruction.kept', slug);
  const now = await deps.around(person, slug);
  await startLoop(deps, person, slug, await ownRow(deps, person, slug, id), now);
  deps.wakeAt?.(nextReading(nowOf(deps)));
  deps.onMoved?.(row.project_id);
  return view(await ownRow(deps, person, slug, id), now);
}

export async function pauseInstruction(
  deps: InstructionsDeps,
  person: Person,
  slug: string,
  id: string,
  paused: boolean,
): Promise<void> {
  const row = await ownRow(deps, person, slug, id);
  if (row.state !== 'kept') throw new AppError('instruction_unread', 409);
  if (row.loop_id) await deps.loops.pause(person, slug, row.loop_id, paused);
  await update(deps.db, id, 'paused = $2', [paused]);
  await journal(deps, person, paused ? 'instruction.paused' : 'instruction.resumed', slug);
  if (!paused) deps.wakeAt?.(nextReading(nowOf(deps)));
  deps.onMoved?.(row.project_id);
}

export async function removeInstruction(
  deps: InstructionsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<void> {
  const row = await ownRow(deps, person, slug, id);
  await leaveLoop(deps, person, slug, row);
  await withAccount(deps.db, person.id, (c) =>
    c.query('delete from instructions where id = $1', [id]),
  );
  await journal(deps, person, 'instruction.removed', slug);
  deps.onMoved?.(row.project_id);
}

export async function instructionSeen(
  deps: InstructionsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<void> {
  const row = await ownRow(deps, person, slug, id);
  await update(deps.db, id, 'seen_at = coalesce(seen_at, $2)', [nowOf(deps)]);
  deps.onMoved?.(row.project_id);
}

/** What the agent of a project is told with every work: null when nothing is kept. */
export async function instructionsNote(db: Database, projectId: string): Promise<string | null> {
  const rows = await withSystem(db, async (c) => {
    const found = await c.query<Row>(
      `select * from instructions where project_id = $1 and state = 'kept' and not paused
       order by created_at`,
      [projectId],
    );
    return found.rows;
  });
  return noteOf(
    rows.flatMap((r) => (r.reading ? [{ ...r, reading: r.reading, answer: answerOf(r) }] : [])),
  );
}

/* ---- what the agent answers, and the daily reading ---- */

async function ownedBy(db: Database, where: string, values: unknown[]): Promise<Owned[]> {
  return withSystem(db, async (c) => {
    const found = await c.query<Owned>(
      `select i.*, p.slug, a.login from instructions i join projects p on p.id = i.project_id
       join accounts a on a.id = i.account_id where ${where} order by i.created_at`,
      values,
    );
    return found.rows;
  });
}

/** The session ended: a sentence read, or what is new at the tool it follows. */
export async function instructionAnswered(
  deps: InstructionsDeps,
  answer: { ref: string; text: string | null; failure: string | null },
): Promise<void> {
  const [row] = await ownedBy(deps.db, 'i.id = $1', [answer.ref]);
  if (!row) return;
  const person = { id: row.account_id, login: row.login };
  if (row.state === 'reading') {
    if (answer.text === null) await sessionLost(deps, row, answer.failure);
    else {
      const now = await deps.around(person, row.slug);
      const read = readAnswer(answer.text, now);
      const reading = read && 'reading' in read ? understood(read.reading, now, row.lang) : null;
      await withSystem(deps.db, (c) =>
        // The person rewrote it meanwhile: the answer is about other words.
        c.query(
          `update instructions set state = $2, reading = $3, why = $4, tries = 0, level = $6
           where id = $1 and state = 'reading' and said = $5`,
          [
            row.id,
            reading ? 'asked' : 'unread',
            reading && JSON.stringify(reading),
            read && 'cannot' in read ? read.cannot : null,
            row.said,
            reading?.level ?? row.level,
          ],
        ),
      );
    }
  } else if (row.state === 'kept' && !row.paused && row.reading) {
    await followed(deps, person, row, row.reading, answer);
  }
  deps.onMoved?.(row.project_id);
}

/** Deaths of a session that say nothing of the sentence, nor of the person's subscription. */
const DIED = new Set(['agent_exited', 'agent_silent', 'agent_lost', 'bridge_unreachable']);

/** Without an answer: started again once when the session only died, else kept with the reason. */
const sessionLost = async (deps: InstructionsDeps, row: Row, failure: string | null) => {
  const again = failure !== null && DIED.has(failure) && row.tries === 0;
  await update(deps.db, row.id, 'why = $2, tries = $3', [
    again ? 'busy' : (failure ?? 'agent_error'),
    again ? 1 : 0,
  ]);
};

async function followed(
  deps: InstructionsDeps,
  person: Person,
  row: Owned,
  reading: InstructionReading,
  { text, failure }: { text: string | null; failure: string | null },
): Promise<void> {
  const read = text === null ? null : readFollowed(text, row.told);
  if (!read) return sessionLost(deps, row, failure);
  if ('cannot' in read) return void (await update(deps.db, row.id, 'why = $2', [read.cannot]));
  const said = read.found.map((f) => f.text).join(' ');
  await update(
    deps.db,
    row.id,
    'why = null, tries = 0, read_at = asked_at, last_text = $2, told = $3',
    [
      said || (row.lang === 'fr' ? 'Rien de nouveau' : 'Nothing new'),
      JSON.stringify([...row.told, ...read.found.map((f) => f.key)].slice(-MAX_TOLD)),
    ],
  );
  if (!read.found.length) return;
  if (read.change && row.level !== 'signal')
    try {
      const spec = await deps.propose(
        person,
        row.slug,
        {
          title: read.change.title,
          request: requestFrom(row.said, read, reading.tool ?? '', row.lang),
          criteria: read.change.criteria,
        },
        row.level,
      );
      await update(deps.db, row.id, 'spec_id = $2', [spec.id]);
      return;
    } catch (error) {
      if (!(error instanceof AppError)) deps.onFailure?.('instruction_propose', error);
    }
  await tell(deps, row);
}

async function tell(deps: InstructionsDeps, row: Pick<Row, 'id' | 'account_id'>): Promise<void> {
  await update(deps.db, row.id, 'waiting_since = $2, seen_at = null', [nowOf(deps)]);
  await deps
    .onWaiting?.({ accountId: row.account_id, instructionId: row.id })
    .catch((error: unknown) => deps.onFailure?.('instruction_notice', error));
}

/** The agent is free again in that project: the oldest sentence that only waited for it goes on. */
export async function goOnReading(deps: InstructionsDeps, projectId: string): Promise<void> {
  const [row] = await ownedBy(
    deps.db,
    `i.project_id = $1 and i.why = 'busy' and not i.paused and i.state in ('reading', 'kept')`,
    [projectId],
  );
  const now = nowOf(deps);
  if (row) await daysReading(deps, row, now, lastReading(now));
}

/**
 * Once a day, at the hour of the loops: what is followed at a tool, the weekly summaries, and the
 * sentences still to be read. Returns the next time, or null when nothing asks for one.
 */
export async function runInstructions(deps: InstructionsDeps): Promise<Date | null> {
  const now = nowOf(deps);
  const tick = lastReading(now);
  const rows = await ownedBy(
    deps.db,
    "(i.state = 'reading' or (i.state = 'kept' and not i.paused))",
    [],
  );
  const daily = rows.filter(
    (r) =>
      r.state === 'reading' ||
      (r.reading?.kind === 'watch' &&
        !r.loop_id &&
        (r.reading.tool || r.reading.weekday !== null)) ||
      (r.reading?.figure && !r.loop_id),
  );
  for (const row of daily)
    await daysReading(deps, row, now, tick).catch((error) =>
      deps.onFailure?.('instruction_read', error),
    );
  return daily.length ? nextReading(now) : null;
}

async function daysReading(deps: InstructionsDeps, row: Owned, now: Date, tick: Date) {
  const person = { id: row.account_id, login: row.login };
  const around = await deps.around(person, row.slug);
  if (row.state === 'reading') return askAgent(deps, person, row.slug, row, around);
  if (await startLoop(deps, person, row.slug, row, around)) return;
  const { reading } = row;
  if (!reading || reading.figure) return;
  if (reading.weekday !== null) {
    if (!around.live || !summaryDue(reading.weekday, row.read_at, tick)) return;
    const lines = await deps.summary(person, row.slug, row.lang);
    if (!lines.length) return;
    await update(deps.db, row.id, 'read_at = $2, last_text = $3', [now, lines.join(' · ')]);
    return tell(deps, row);
  }
  const tool = placed(reading, around);
  if (!follows(reading, tool?.kind) || !tool?.account) return;
  if (row.read_at && +row.read_at >= +tick) return;
  try {
    await deps.ask(person, row.slug, {
      ref: row.id,
      reads: tool.account.id,
      prompt: followPrompt(
        { said: row.said, reading, answer: answerOf(row), told: row.told, lang: row.lang },
        row.read_at,
      ),
    });
    // Read once it answered: a session that fails loses nothing of what arrived meanwhile.
    await update(deps.db, row.id, 'asked_at = $2, why = null', [now]);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    // Not read today: what is new is read the next time, since the last reading.
    await update(deps.db, row.id, 'why = $2', [LATER.has(error.code) ? 'busy' : error.code]);
  }
}

/** What a sentence told and the person has not seen yet, for « À décider ». */
export async function openInstructions(deps: { db: Database }, accountId: string) {
  return withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{
      id: string;
      slug: string;
      name: string;
      since: Date;
      subject: string;
    }>(
      `select i.id, p.slug, p.name, i.waiting_since as since, coalesce(i.last_text, i.said) as subject
       from instructions i join projects p on p.id = i.project_id
       where i.account_id = $1 and i.waiting_since is not null and i.seen_at is null and not i.paused`,
      [accountId],
    );
    return found.rows;
  });
}
