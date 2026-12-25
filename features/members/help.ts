import type {
  AdminHelpResponse,
  HelpResponse,
  HelpThreadResponse,
  HelpWork,
  HelpWorksResponse,
  WorkItemResponse,
} from '@pono/contracts';
import { letter } from '@pono/inbox';
import { AppError, recordJournal, withAccount, withSystem, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import { clean } from '@pono/contracts';
import { captureKeys, captureOf, listWorks, workItems, workOf, type Work } from '@pono/work';
import { AnswerInput, HelpInput, MAX_HELP_A_DAY } from './domain.ts';
import type { Person } from './people.ts';
import { accessOf, noteLook, type Access, type MembersDeps } from './shared.ts';

/** The owner's side: what they asked, until when, what was opened, what was answered. */
export async function readHelp(db: Database, owner: Person, slug: string): Promise<HelpResponse> {
  const project = await findProject(db, owner.id, slug);
  return withAccount(db, owner.id, async (c) => {
    const found = await c.query<{
      reason: string;
      asked_at: Date;
      expires_at: Date;
      open: boolean;
      answer: string | null;
      answered_at: Date | null;
      answered_by: string | null;
    }>(
      `select reason, asked_at, expires_at, answer, answered_at, answered_by,
              closed_at is null and expires_at > now() as open
       from project_help where project_id = $1`,
      [project.id],
    );
    const row = found.rows[0];
    if (!row) return { help: null, looks: [] };
    const looks = await c.query<{ at: Date; actor: string; data: { what: string; ref?: string } }>(
      `select at, actor, data from journal
       where account_id = $1 and kind = 'help.viewed' and data->>'project' = $2 and at >= $3
       order by id desc limit 50`,
      [owner.id, project.id, row.asked_at],
    );
    return {
      help: {
        reason: row.reason,
        askedAt: row.asked_at.toISOString(),
        expiresAt: row.expires_at.toISOString(),
        open: row.open,
        answer: row.answer,
        answeredAt: row.answered_at?.toISOString() ?? null,
        answeredBy: row.answered_by,
      },
      looks: looks.rows.map((l) => ({
        at: l.at.toISOString(),
        by: l.actor,
        what: l.data.what as HelpResponse['looks'][number]['what'],
        ref: l.data.ref ?? null,
      })),
    };
  });
}

const link = (deps: MembersDeps, path: string) => `${deps.publicUrl.replace(/\/$/, '')}${path}`;

/** Never stops what was asked: without a mailer, or when it fails, the console still shows it. */
async function tell(
  deps: MembersDeps,
  to: (string | null)[],
  mail: Parameters<typeof letter>[0],
): Promise<void> {
  if (!deps.mailer) return;
  for (const address of new Set(to)) {
    if (!address) continue;
    try {
      await deps.mailer.send({ to: address, ...letter(mail) });
    } catch (error) {
      deps.onFailure?.('help_mail_failed', error);
    }
  }
}

/** The owner opens one project, to read, for the days they choose. */
export async function askHelp(
  deps: MembersDeps,
  owner: Person,
  slug: string,
  input: unknown,
): Promise<void> {
  const parsed = HelpInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_help', 400);
  const { reason, days } = parsed.data;
  const project = await findProject(deps.db, owner.id, slug);
  await withAccount(deps.db, owner.id, async (c) => {
    await c.query('select 1 from projects where id = $1 for update', [project.id]);
    const asked = await c.query<{ n: number }>(
      `select count(*)::int as n from journal
       where account_id = $1 and kind = 'help.asked' and at > now() - interval '1 day'`,
      [owner.id],
    );
    if (asked.rows[0]!.n >= MAX_HELP_A_DAY) throw new AppError('too_many_help', 429);
    const made = await c.query(
      `insert into project_help (project_id, account_id, reason, expires_at)
       values ($1, $2, $3, now() + make_interval(days => $4))
       on conflict (project_id) do update set reason = excluded.reason, asked_at = now(),
         expires_at = excluded.expires_at, closed_at = null,
         answer = null, answered_at = null, answered_by = null
       where project_help.closed_at is not null or project_help.expires_at <= now()`,
      [project.id, owner.id, reason, days],
    );
    if (!made.rowCount) throw new AppError('help_open', 409);
    await recordJournal(c, {
      accountId: owner.id,
      actor: owner.login,
      kind: 'help.asked',
      subject: project.slug,
      data: { days },
    });
  });
  const admins = await withSystem(deps.db, (c) =>
    c.query<{ email: string | null }>("select email from accounts where role = 'admin'"),
  );
  await tell(
    deps,
    admins.rows.map((a) => a.email),
    {
      subject: `Aide demandée / Help asked · ${project.name}`,
      link: link(deps, `/shared/${project.id}`),
      fr: [`${owner.login} demande de l’aide sur « ${project.name} »`, reason],
      en: [`${owner.login} asks for help on « ${project.name} »`, reason],
      why: {
        fr: 'Tu reçois cet e-mail parce que tu administres Pono.',
        en: 'You receive this e-mail because you administer Pono.',
      },
    },
  );
}

/** The owner closes it: the very next request of the operator is refused. */
export async function closeHelp(db: Database, owner: Person, slug: string): Promise<void> {
  const project = await findProject(db, owner.id, slug);
  await withAccount(db, owner.id, async (c) => {
    const closed = await c.query(
      `update project_help set closed_at = now()
       where project_id = $1 and closed_at is null and expires_at > now()`,
      [project.id],
    );
    if (!closed.rowCount) throw new AppError('not_found', 404);
    await recordJournal(c, {
      accountId: owner.id,
      actor: owner.login,
      kind: 'help.closed',
      subject: project.slug,
    });
  });
}

/** For administration (the caller checks the role): who asked for help and is still open to it. */
export async function openHelp(db: Database): Promise<AdminHelpResponse> {
  return withSystem(db, async (c) => {
    const found = await c.query<{
      id: string;
      name: string;
      login: string;
      reason: string;
      asked_at: Date;
      expires_at: Date;
      answered: boolean;
    }>(
      `select p.id, p.name, a.login, h.reason, h.asked_at, h.expires_at,
              h.answered_at is not null as answered
       from project_help h join projects p on p.id = h.project_id
       join accounts a on a.id = h.account_id
       where h.closed_at is null and h.expires_at > now()
       order by h.answered_at is not null, h.asked_at`,
    );
    return {
      requests: found.rows.map((r) => ({
        project: r.id,
        name: r.name,
        owner: r.login,
        reason: r.reason,
        askedAt: r.asked_at.toISOString(),
        expiresAt: r.expires_at.toISOString(),
        answered: r.answered,
      })),
    };
  });
}

/** The operator's door to what a member never sees: only through an open request. */
async function helping(deps: MembersDeps, person: Person, projectId: string): Promise<Access> {
  const access = await accessOf(deps.db, person, projectId);
  if (!access.help) throw new AppError('not_found', 404);
  return access;
}

/** The one thing the operator writes: an answer the owner reads in the project and by e-mail. */
export async function answerHelp(
  deps: MembersDeps,
  person: Person,
  projectId: string,
  input: unknown,
): Promise<void> {
  const { owner, project } = await helping(deps, person, projectId);
  const parsed = AnswerInput.safeParse(input);
  if (!parsed.success) throw new AppError('invalid_help', 400);
  const { answer } = parsed.data;
  const email = await withSystem(deps.db, async (c) => {
    await c.query(
      `update project_help set answer = $2, answered_at = now(), answered_by = $3
       where project_id = $1`,
      [project.id, answer, person.login],
    );
    await recordJournal(c, {
      accountId: owner.id,
      actor: person.login,
      kind: 'help.answered',
      subject: project.slug,
    });
    const found = await c.query<{ email: string | null }>(
      'select email from accounts where id = $1',
      [owner.id],
    );
    return found.rows[0]?.email ?? null;
  });
  await tell(deps, [email], {
    subject: `Réponse de Pono / Pono’s answer · ${project.name}`,
    link: link(deps, `/projects/${project.slug}?tab=settings#help`),
    fr: [`${person.login} répond à ta demande d’aide sur « ${project.name} »`, answer],
    en: [`${person.login} answers your request for help on « ${project.name} »`, answer],
    why: {
      fr: 'Tu reçois cet e-mail parce que tu as demandé de l’aide dans Pono.',
      en: 'You receive this e-mail because you asked for help in Pono.',
    },
  });
}

const NAMED = /\b([A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|DSN|URL)[A-Z0-9_]*\s*[=:]\s*)\S+/g;
/** What an agent or its tools said, without what could open something. */
export const cleanThread = (text: string) => clean(text.replace(NAMED, '$1[…]'));

const lineOf = (work: Work): HelpWork => ({
  id: work.id,
  agent: work.agent,
  request: cleanThread(work.request),
  state: work.state,
  failure: work.failure,
  stopReason: work.stopReason,
  summary: work.summary === null ? null : cleanThread(work.summary),
  delivery: work.delivery?.state ?? null,
  createdAt: work.createdAt.toISOString(),
  endedAt: work.endedAt?.toISOString() ?? null,
});

export async function helpWorks(
  deps: MembersDeps,
  person: Person,
  projectId: string,
): Promise<HelpWorksResponse> {
  const access = await helping(deps, person, projectId);
  const { owner, project } = access;
  const works = await listWorks(deps, owner, project.slug);
  await noteLook(deps.db, person, access, 'works');
  return { works: works.map(lineOf) };
}

/** A sentence arrives in pieces: joined first, or a secret cut in two would pass the cleaning. */
function cleanItems(items: WorkItemResponse[]): WorkItemResponse[] {
  const joined: WorkItemResponse[] = [];
  for (const line of items) {
    const last = joined.at(-1);
    const { item } = line;
    if (
      last &&
      (item.kind === 'message' || item.kind === 'thought' || item.kind === 'stderr') &&
      last.item.kind === item.kind
    )
      last.item = { ...item, text: last.item.text + item.text };
    else joined.push({ ...line });
  }
  return joined.map((line) => {
    const { item } = line;
    if ('text' in item) return { ...line, item: { ...item, text: cleanThread(item.text) } };
    if ('title' in item) return { ...line, item: { ...item, title: cleanThread(item.title) } };
    if (item.kind === 'plan')
      return {
        ...line,
        item: {
          ...item,
          entries: item.entries.map((e) => ({ ...e, content: cleanThread(e.content) })),
        },
      };
    return line;
  });
}

async function workHere(deps: MembersDeps, access: Access, workId: string): Promise<Work> {
  const work = await workOf(deps, access.owner, workId);
  // The owner has other projects: they did not open those.
  if (work.projectSlug !== access.project.slug) throw new AppError('not_found', 404);
  return work;
}

export async function helpThread(
  deps: MembersDeps,
  person: Person,
  projectId: string,
  workId: string,
): Promise<HelpThreadResponse> {
  const access = await helping(deps, person, projectId);
  const work = await workHere(deps, access, workId);
  const items = await workItems(deps, access.owner, work.id);
  const captures = await captureKeys(deps.db, work.id);
  await noteLook(
    deps.db,
    person,
    access,
    'work',
    cleanThread(work.request).split('\n')[0]!.slice(0, 80),
  );
  return {
    project: { id: access.project.id, name: access.project.name },
    work: lineOf(work),
    items: cleanItems(items.map((i) => ({ seq: i.seq, at: i.at.toISOString(), item: i.item }))),
    captures,
  };
}

export async function helpCapture(
  deps: MembersDeps,
  person: Person,
  projectId: string,
  workId: string,
  key: string,
): Promise<{ mime: string; bytes: Buffer }> {
  const access = await helping(deps, person, projectId);
  const work = await workHere(deps, access, workId);
  const shot = await captureOf(deps.db, access.owner, work.id, key);
  await noteLook(deps.db, person, access, 'capture');
  return shot;
}
