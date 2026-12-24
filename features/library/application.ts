import { parse } from 'yaml';
import type {
  ProjectSkillsResponse,
  SkillFilesResponse,
  SkillReading,
  SkillsResponse,
} from '@pono/contracts';
import { AppError, readZip, recordJournal, withAccount, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import { skillCards, skillFiles } from '@pono/skills';
import {
  BYTES_MAX,
  FileList,
  filesIn,
  FILES_MAX,
  headerOf,
  OWN_MAX,
  PONO_KEY,
  ponoKey,
  repositoryOf,
  skillFolders,
  splitHeader,
  stateOf,
  type RawFile,
  type SkillFile,
  type SkillProblem,
} from './domain.ts';
import type { SkillDirectory, SkillSource } from './ports.ts';

export interface LibraryDeps {
  db: Database;
  source: SkillSource;
  directory: SkillDirectory;
  /** The skills the project's method proposes, by Pono's names. */
  proposed: (person: { id: string }, project: { id: string }) => Promise<string[]>;
}

interface Person {
  id: string;
  login: string;
}
interface OwnRow {
  id: string;
  name: string;
  description: string;
  files: SkillFile[];
}
interface OwnCard {
  id: string;
  name: string;
  description: string;
  source: string | null;
  count: number;
  updated_at: Date;
}

const refused = (problem: SkillProblem): never => {
  throw new AppError(problem, 422);
};

/** A skill read from its files, checked; keeps nothing. */
function understood(
  files: readonly RawFile[],
  folder: string,
  from: string,
): SkillReading['skill'] {
  const found = filesIn(files, folder);
  if ('problem' in found) return refused(found.problem);
  const { header, body } = splitHeader(found.files[0]!.content);
  let data: unknown = null;
  try {
    data = parse(header, { maxAliasCount: 0 });
  } catch {
    // An unreadable header: the first sentence speaks for it.
  }
  const said = headerOf(data, body, folder.split('/').filter(Boolean).at(-1) ?? '');
  if (!said) return refused('skill_no_description');
  return { ...said, files: found.files, left: found.left, source: from || null };
}

const encoder = new TextEncoder();
const raw = (files: readonly SkillFile[]): RawFile[] =>
  files.map((f) => ({
    path: f.path.replaceAll('\\', '/'),
    bytes: f.encoding ? Buffer.from(f.content, f.encoding) : encoder.encode(f.content),
  }));

/** One skill among the folders found, or the list to choose from. */
function pick(
  files: RawFile[],
  paths: readonly string[],
  wanted: string | null,
  from: string,
): SkillReading {
  const folders = skillFolders(paths);
  if (!folders.length) return refused('skill_no_file');
  const exact =
    wanted === null
      ? undefined
      : (folders.find((f) => f === wanted) ??
        folders.find(
          (f) => f.split('/').filter(Boolean).at(-1) === wanted.split('/').filter(Boolean).at(-1),
        ));
  // A SKILL.md at the top is the skill itself, whatever its examples hold.
  const chosen = exact ?? (folders.length === 1 || folders[0] === '' ? folders[0]! : undefined);
  if (chosen === undefined)
    return {
      choices: folders.map((folder) => ({ folder, name: folder.split('/').at(-2)! })),
      skill: null,
    };
  return { choices: [], skill: understood(files, chosen, from) };
}

async function fromRepository(
  deps: LibraryDeps,
  address: string,
  wanted: string | null,
): Promise<SkillReading> {
  const asked = repositoryOf(address, deps.source.host);
  if (!asked) throw new AppError('skill_address', 422);
  const archive = await deps.source
    .archive(asked.repository, asked.ref)
    .catch((error: { code?: string }) => {
      throw new AppError(
        error.code === 'skill_too_large' ? 'skill_too_large' : 'skill_source_missing',
        422,
      );
    });
  // The archive puts everything under one folder of its own.
  const inside = (path: string) => path.slice(path.indexOf('/') + 1);
  const paths: string[] = [];
  readZip(archive, (path) => {
    paths.push(inside(path));
    return false;
  });
  const under = asked.folder ? `${asked.folder}/` : '';
  const folder = wanted ?? (under || null);
  const listed = under && !wanted ? paths.filter((p) => p.startsWith(under)) : paths;
  const folders = skillFolders(listed);
  const target =
    folder === null
      ? undefined
      : (folders.find((f) => f === folder) ??
        folders.find((f) => f.split('/').at(-2) === folder.split('/').filter(Boolean).at(-1)));
  const chosen = target ?? (folders.length === 1 || folders[0] === '' ? folders[0] : undefined);
  const from = `${asked.repository}${asked.ref ? `@${asked.ref}` : ''}${chosen ? `/${chosen.replace(/\/$/, '')}` : ''}`;
  if (chosen === undefined) return pick([], listed, folder, from);
  return pick(
    unpacked(archive, (p) => inside(p), chosen),
    listed,
    chosen,
    from,
  );
}

/** The files of one folder of an archive; stops at the limits instead of unpacking everything. */
function unpacked(archive: Uint8Array, name: (path: string) => string, folder: string): RawFile[] {
  let count = 0;
  let bytes = 0;
  const found = readZip(archive, (path, size) => {
    if (!name(path).startsWith(folder)) return false;
    // Pictures and fonts are left out later, by name: they still count here, with room for them.
    count += 1;
    bytes += size;
    if (count > FILES_MAX * 5 || bytes > BYTES_MAX * 20) refused('skill_too_large');
    return true;
  });
  return [...found].map(([path, content]) => ({ path: name(path), bytes: content }));
}

/**
 * Reads a skill from where the person says, and answers all of it (C5): nothing is kept. A place
 * with several skills answers their folders, to choose from.
 */
export async function readSkill(deps: LibraryDeps, input: unknown): Promise<SkillReading> {
  const asked = (input ?? {}) as Record<string, unknown>;
  const folder = typeof asked.folder === 'string' ? asked.folder : null;
  const text = (key: string) => (typeof asked[key] === 'string' ? (asked[key] as string) : '');
  if (asked.from === 'repository') return fromRepository(deps, text('address'), folder);
  if (asked.from === 'files') {
    const files = FileList.safeParse(asked.files);
    if (!files.success) return refused('skill_no_file');
    return pick(
      raw(files.data),
      files.data.map((f) => f.path),
      folder,
      text('label').slice(0, 300),
    );
  }
  if (asked.from === 'zip') {
    const archive = Buffer.from(text('data'), 'base64');
    let paths: string[] = [];
    try {
      readZip(archive, (path) => {
        paths.push(path);
        return false;
      });
    } catch {
      throw new AppError('skill_not_zip', 422);
    }
    const folders = skillFolders(paths);
    paths = folders.length ? paths : [];
    const target = folder !== null && folders.includes(folder) ? folder : folders[0];
    const only = folder !== null || folders.length <= 1 || target === '';
    return pick(
      only && target !== undefined ? unpacked(archive, (p) => p, target) : [],
      paths,
      folder,
      text('label').slice(0, 300),
    );
  }
  if (asked.from === 'text') {
    const body = text('body').trim();
    const header = `---\nname: ${JSON.stringify(text('name').trim())}\ndescription: ${JSON.stringify(text('description').trim())}\n---\n\n`;
    if (!body || !text('name').trim() || !text('description').trim())
      return refused('skill_no_description');
    return pick(raw([{ path: 'SKILL.md', content: `${header}${body}\n` }]), ['SKILL.md'], null, '');
  }
  throw new AppError('skill_address', 422);
}

/** Keeps the skill the person has read (C5, C6): checked again, private to the account. */
export async function keepSkill(
  deps: Pick<LibraryDeps, 'db'>,
  person: Person,
  input: { files?: unknown; source?: unknown },
  id?: string,
): Promise<{ id: string }> {
  const files = FileList.safeParse(input.files);
  if (!files.success) return refused('skill_no_file');
  const skill = understood(
    raw(files.data),
    '',
    typeof input.source === 'string' ? input.source : '',
  )!;
  // Read first, then kept: what arrives here was already sorted, so nothing is dropped in silence.
  if (skill.left.length) throw new AppError('skill_image', 422);
  if (skillCards().some((c) => c.name === skill.name)) throw new AppError('skill_name_pono', 409);
  return withAccount(deps.db, person.id, async (c) => {
    const known = await c.query<{ id: string; name: string }>(
      'select id, name from own_skills where account_id = $1',
      [person.id],
    );
    if (id && !known.rows.some((r) => r.id === id)) throw new AppError('not_found', 404);
    if (known.rows.some((r) => r.name === skill.name && r.id !== id))
      throw new AppError('skill_name_taken', 409);
    if (!id && known.rows.length >= OWN_MAX) throw new AppError('skills_full', 409);
    const values = [skill.name, skill.description, JSON.stringify(skill.files)];
    const saved = id
      ? await c.query<{ id: string }>(
          `update own_skills set name = $1, description = $2, files = $3, updated_at = now()
           where id = $4 and account_id = $5 returning id`,
          [...values, id, person.id],
        )
      : await c.query<{ id: string }>(
          `insert into own_skills (name, description, files, source, account_id)
           values ($1, $2, $3, $4, $5) returning id`,
          [...values, skill.source?.slice(0, 300) ?? null, person.id],
        );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: id ? 'skill.changed' : 'skill.added',
      subject: skill.name,
      data: { source: skill.source },
    });
    return { id: saved.rows[0]!.id };
  });
}

const UUID = /^[0-9a-f-]{36}$/;

/** Forgets one of the person's skills; every project loses it (C8). */
export async function removeSkill(
  deps: Pick<LibraryDeps, 'db'>,
  person: Person,
  id: string,
): Promise<void> {
  if (!UUID.test(id)) throw new AppError('not_found', 404);
  await withAccount(deps.db, person.id, async (c) => {
    const removed = await c.query<{ name: string }>(
      'delete from own_skills where id = $1 and account_id = $2 returning name',
      [id, person.id],
    );
    if (!removed.rows[0]) throw new AppError('not_found', 404);
    await c.query('delete from project_skills where skill = $1 and account_id = $2', [
      id,
      person.id,
    ]);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'skill.removed',
      subject: removed.rows[0].name,
      data: {},
    });
  });
}

/** What a list says of the person's skills: their files, pictures included, stay in the database. */
const ownCards = (db: Database, accountId: string): Promise<OwnCard[]> =>
  withAccount(db, accountId, async (c) => {
    const found = await c.query<OwnCard>(
      `select id, name, description, source, updated_at, jsonb_array_length(files) as count
       from own_skills where account_id = $1 order by name`,
      [accountId],
    );
    return found.rows;
  });

const ownFiles = (db: Database, accountId: string, ids: readonly string[]): Promise<OwnRow[]> =>
  withAccount(db, accountId, async (c) => {
    const found = await c.query<OwnRow>(
      `select id, name, description, files from own_skills
       where account_id = $1 and id = any ($2::uuid[]) order by name`,
      [accountId, ids],
    );
    return found.rows;
  });

/** Pono's skills and the person's. */
export async function listSkills(
  deps: Pick<LibraryDeps, 'db'>,
  person: Pick<Person, 'id'>,
): Promise<SkillsResponse> {
  const own = await ownCards(deps.db, person.id);
  return {
    pono: skillCards().map(({ name, ...card }) => ({
      key: ponoKey(name),
      name,
      ...card,
      files: skillFiles([name], '').files.length,
    })),
    mine: own.map((s) => ({
      key: s.id,
      name: s.name,
      description: s.description,
      source: s.source,
      files: s.count,
      updatedAt: s.updated_at.toISOString(),
    })),
  };
}

/** Every file of a skill, to read it whole (C1). */
export async function skillContent(
  deps: Pick<LibraryDeps, 'db'>,
  person: Pick<Person, 'id'>,
  key: string,
): Promise<SkillFilesResponse> {
  if (key.startsWith(PONO_KEY)) {
    const name = key.slice(PONO_KEY.length);
    const { files, missing } = skillFiles([name], '');
    if (missing.length) throw new AppError('not_found', 404);
    const listed = files.map((f) => ({ path: f.path.slice(name.length + 2), content: f.content }));
    const main = listed.findIndex((f) => f.path === 'SKILL.md');
    return { files: [listed[main]!, ...listed.filter((_, i) => i !== main)] };
  }
  const [own] = UUID.test(key) ? await ownFiles(deps.db, person.id, [key]) : [];
  if (!own) throw new AppError('not_found', 404);
  return { files: own.files };
}

async function said(db: Database, accountId: string, projectId: string) {
  return withAccount(db, accountId, async (c) => {
    const found = await c.query<{ skill: string; is_on: boolean }>(
      'select skill, is_on from project_skills where project_id = $1 and account_id = $2',
      [projectId, accountId],
    );
    return new Map(found.rows.map((r) => [r.skill, r.is_on]));
  });
}

/** Which skills are on in a project, and why (C2). */
export async function projectSkills(
  deps: LibraryDeps,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<ProjectSkillsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const [own, words, proposed] = await Promise.all([
    ownCards(deps.db, person.id),
    said(deps.db, person.id, project.id),
    deps.proposed(person, project),
  ]);
  return {
    skills: [
      ...skillCards().map((card) => ({
        key: ponoKey(card.name),
        ...stateOf(
          { always: card.always, proposed: proposed.includes(card.name) },
          words.get(ponoKey(card.name)),
        ),
      })),
      ...own.map((s) => ({
        key: s.id,
        ...stateOf({ always: false, proposed: false }, words.get(s.id)),
      })),
    ],
  };
}

/** The person turns a skill on or off in a project; a safety skill stays on (C3). */
export async function turnSkill(
  deps: Pick<LibraryDeps, 'db'>,
  person: Person,
  slug: string,
  key: string,
  on: unknown,
): Promise<void> {
  if (typeof on !== 'boolean') throw new AppError('skill_unknown', 422);
  const project = await findProject(deps.db, person.id, slug);
  const card = skillCards().find((s) => ponoKey(s.name) === key);
  const own = card ? undefined : (await ownCards(deps.db, person.id)).find((s) => s.id === key);
  if (!card && !own) throw new AppError('not_found', 404);
  if (card?.always) throw new AppError('skill_always', 409);
  await withAccount(deps.db, person.id, async (c) => {
    await c.query(
      `insert into project_skills (project_id, account_id, skill, is_on) values ($1, $2, $3, $4)
       on conflict (project_id, skill) do update set is_on = excluded.is_on, chosen_at = now()`,
      [project.id, person.id, key, on],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: on ? 'project.skill_on' : 'project.skill_off',
      subject: project.slug,
      data: { skill: card?.name ?? own!.name },
    });
  });
}

/** One skill as the agent receives it: its files, relative to its folder. */
export interface SkillForAgent {
  name: string;
  description: string;
  design: boolean;
  files: SkillFile[];
}

/** What a work gives its agent (C4): exactly the skills that are on, `proposed` by its method. */
export async function projectSkillSet(
  deps: Pick<LibraryDeps, 'db'>,
  accountId: string,
  projectId: string,
  proposed: readonly string[],
): Promise<SkillForAgent[]> {
  const words = await said(deps.db, accountId, projectId);
  const own = await ownFiles(
    deps.db,
    accountId,
    [...words].flatMap(([key, on]) => (on && UUID.test(key) ? [key] : [])),
  );
  return [
    ...skillCards()
      .filter(
        (card) =>
          stateOf(
            { always: card.always, proposed: proposed.includes(card.name) },
            words.get(ponoKey(card.name)),
          ).on,
      )
      .map((card) => {
        const files = skillFiles([card.name], '').files.map((f) => ({
          path: f.path.slice(card.name.length + 2),
          content: f.content,
        }));
        const { header, body } = splitHeader(files.find((f) => f.path === 'SKILL.md')!.content);
        const head = headerOf(parse(header), body, card.name)!;
        return {
          name: card.name,
          description: head.description,
          design: card.family === 'design',
          files,
        };
      }),
    ...own.map((s) => ({
      name: s.name,
      description: s.description,
      design: false,
      files: s.files,
    })),
  ];
}

/** The public directory, on the person's search (C5). */
export async function searchSkills(deps: Pick<LibraryDeps, 'directory'>, words: string) {
  const asked = words.trim().slice(0, 100);
  if (asked.length < 2) return { found: [] };
  const found = await deps.directory.search(asked).catch(() => {
    throw new AppError('skill_directory', 422);
  });
  return { found };
}
