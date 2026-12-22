import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { RoadmapResponse } from '@pono/contracts';
import {
  calendarFile,
  roadmap,
  type CalendarWords,
  type PlanFiles,
  type SpecFact,
} from '@pono/plan';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import { listSpecs, type SpecsDeps } from '@pono/specs';
import { projectFiles, type WorkDeps } from '@pono/work';
import { CALENDAR_FILE, CALENDAR_MESSAGES, type Locale } from './domain.ts';

export interface RoadmapDeps {
  db: Database;
  /** Absent when the code host is not configured: the plan cannot be read. */
  work?: WorkDeps | undefined;
  /** Absent when the sandbox is not configured: no spec of Pono to join. */
  specs?: SpecsDeps | undefined;
  /** How the plan files are read; by default from the project's repository through `work`. */
  files?: (projectId: string) => Promise<PlanFiles | null>;
}

interface Person {
  id: string;
  login: string;
}

const today = (now: Date) => now.toISOString().slice(0, 10);
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

async function factsOf(deps: RoadmapDeps, person: Person, slug: string): Promise<SpecFact[]> {
  if (!deps.specs) return [];
  return (await listSpecs(deps.specs, person, slug)).map((s) => ({
    id: s.id,
    number: s.number,
    title: s.title,
    state: s.state,
    gate: s.gate,
    prNumber: s.prNumber,
    prUrl: s.prUrl,
    quota: s.quota
      ? {
          until: s.quota.until?.toISOString() ?? null,
          resumesAt: s.quota.resumesAt?.toISOString() ?? null,
        }
      : null,
    autostart: s.autostart
      ? { at: s.autostart.at?.toISOString() ?? null, held: s.autostart.held }
      : null,
    updatedAt: s.updatedAt.toISOString(),
  }));
}

/** The project's roadmap for its owner (C3): read on `staging`, else `main`. */
export async function roadmapOf(
  deps: RoadmapDeps,
  person: Person,
  slug: string,
  now = new Date(),
): Promise<RoadmapResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const calendar = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<{ created_at: Date }>(
      'select created_at from calendars where project_id = $1',
      [project.id],
    );
    return found.rows[0] ? { createdAt: found.rows[0].created_at.toISOString() } : null;
  });
  const base = {
    project: { slug: project.slug, name: project.name },
    calendar,
  };
  const read = deps.files ?? (deps.work ? (id: string) => projectFiles(deps.work!, id) : null);
  const files = project.state === 'ready' && read ? await read(project.id).catch(() => null) : null;
  if (!files)
    return { ...base, readable: false, ref: null, text: null, problems: [], roadmap: null };
  const plan = files.plan;
  return {
    ...base,
    readable: true,
    ref: files.ref,
    text: files.texts.plan,
    problems: plan?.problems ?? [],
    roadmap: plan?.plan ? roadmap(plan.plan, await factsOf(deps, person, slug), today(now)) : null,
  };
}

/** A new calendar address (C7): the token is shown once, only its hash is kept. */
export async function makeCalendar(
  db: Database,
  person: Person,
  slug: string,
  locale: Locale,
  publicUrl: string,
): Promise<{ url: string; createdAt: string }> {
  const project = await findProject(db, person.id, slug);
  const token = randomBytes(32).toString('base64url');
  const createdAt = await withAccount(db, person.id, async (c) => {
    const saved = await c.query<{ created_at: Date }>(
      `insert into calendars (project_id, account_id, token_hash, locale) values ($1, $2, $3, $4)
       on conflict (project_id) do update set token_hash = excluded.token_hash,
         locale = excluded.locale, created_at = now()
       returning created_at`,
      [project.id, person.id, hash(token), locale],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'calendar.made',
      subject: project.slug,
    });
    return saved.rows[0]!.created_at.toISOString();
  });
  return { url: `${publicUrl.replace(/\/$/, '')}/v1/calendars/${token}.ics`, createdAt };
}

const require = createRequire(import.meta.url);
const wordsCache = new Map<Locale, CalendarWords>();
function wordsOf(locale: Locale): CalendarWords {
  let words = wordsCache.get(locale);
  if (!words) {
    const all = JSON.parse(
      readFileSync(require.resolve(`@pono/i18n/messages/${locale}.json`), 'utf8'),
    ) as Record<string, string>;
    words = Object.fromEntries(
      Object.entries(CALENDAR_MESSAGES).map(([key, message]) => [key, all[message] ?? key]),
    ) as unknown as CalendarWords;
    wordsCache.set(locale, words);
  }
  return words;
}

/** The calendar file behind an address (C7); a wrong or replaced token is not found. */
export async function calendarOf(
  deps: RoadmapDeps,
  file: string,
  now = new Date(),
): Promise<string> {
  const token = CALENDAR_FILE.exec(file)?.[1];
  if (!token) throw new AppError('not_found', 404);
  const owner = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; login: string; slug: string; locale: Locale }>(
      `select a.id, a.login, p.slug, k.locale from calendars k
       join accounts a on a.id = k.account_id join projects p on p.id = k.project_id
       where k.token_hash = $1`,
      [hash(token)],
    );
    return found.rows[0];
  });
  if (!owner) throw new AppError('not_found', 404);
  const person = { id: owner.id, login: owner.login };
  const read = await roadmapOf(deps, person, owner.slug, now);
  const map = read.roadmap ?? {
    phases: [],
    current: null,
    specs: { done: 0, total: 0 },
    outside: [],
    decision: null,
    milestone: null,
    events: [],
  };
  return calendarFile(read.project, map, wordsOf(owner.locale), now);
}
