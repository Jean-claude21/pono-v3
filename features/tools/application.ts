import {
  TOOL_CATEGORIES,
  type Measure,
  type ProjectToolsResponse,
  type ToolAccount,
  type ToolsResponse,
} from '@pono/contracts';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type Vault,
} from '@pono/platform';
import { findProject } from '@pono/projects';
import { removeSecret, setSecret, type SecretsDeps } from '@pono/secrets';
import {
  checkAddress,
  freeLabel,
  GIVES,
  keyOf,
  NewTool,
  placeFor,
  sealContext,
  senderPlace,
  TOOL_LIMIT,
  ToolChoice,
  type Category,
  type Place,
} from './domain.ts';
import {
  TOOL_PROBLEMS,
  type MeasurePeriod,
  type MeasureReading,
  type SiteHost,
  type ToolAccess,
  type ToolHost,
  type ToolProblem,
} from './ports.ts';

export interface ToolsDeps {
  db: Database;
  vault: Vault;
  /** The kinds of tool there are, one adapter each. */
  hosts: readonly ToolHost[];
  /** Where the application's own keys are kept (spec 021). */
  secrets: SecretsDeps;
  onFailure?: (code: string, error: unknown) => void;
  /** Whether a site of this project lives on its hosting account (spec 025): it goes first. */
  siteExists?: (projectId: string) => Promise<boolean>;
  /** The name of the site everyone sees, once there is one (spec 041). */
  liveHost?: (projectId: string) => Promise<string | null>;
  /** Pono's own account lets a database go (spec 030); what the other account accepts it with. */
  offerDatabase?: (databaseId: string) => Promise<string>;
  /** Refuses while an agent works or a release is under way: their databases must not move. */
  settled?: (projectId: string) => Promise<void>;
}

export interface Person {
  id: string;
  login: string;
}

export interface ToolRow {
  id: string;
  account_id: string;
  kind: string;
  label: string;
  address: string | null;
  sealed: string;
  identity: string;
  places: Place[];
  problem: ToolProblem | null;
  checked_at: Date;
}

export function problemOf(error: unknown): ToolProblem {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'address_refused') return 'tool_address_refused';
  return TOOL_PROBLEMS.find((p) => p === code) ?? 'tool_unreachable';
}

const refuse = (error: unknown): never => {
  if (error instanceof AppError) throw error;
  const problem = problemOf(error);
  // Never a 5xx: a tool that does not answer is not an incident of Pono's.
  throw new AppError(problem, 422);
};

export function hostOf(deps: Pick<ToolsDeps, 'hosts'>, kind: string): ToolHost {
  const host = deps.hosts.find((h) => h.id === kind);
  if (!host) throw new AppError('tool_unknown', 404);
  return host;
}

export const accessOf = (deps: Pick<ToolsDeps, 'vault'>, row: ToolRow): ToolAccess => ({
  key: deps.vault.open(row.sealed, sealContext(row.account_id, row.id)),
  address: row.address,
});

export async function toolRow(
  db: Database,
  person: Pick<Person, 'id'>,
  id: string,
): Promise<ToolRow> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError('not_found', 404);
  const row = await withAccount(db, person.id, async (c) => {
    const found = await c.query<ToolRow>(
      'select * from tool_accounts where id = $1 and account_id = $2',
      [id, person.id],
    );
    return found.rows[0];
  });
  if (!row) throw new AppError('not_found', 404);
  return row;
}

/** The kinds of tool, and the person's accounts with the projects that use them; never a key. */
export async function listTools(
  deps: Pick<ToolsDeps, 'db' | 'hosts'>,
  person: Pick<Person, 'id'>,
): Promise<ToolsResponse> {
  return withAccount(deps.db, person.id, async (c) => {
    const rows = await c.query<
      Omit<ToolRow, 'sealed'> & { projects: { slug: string; name: string }[] }
    >(
      `select t.id, t.account_id, t.kind, t.label, t.address, t.identity, t.places,
         t.problem, t.checked_at,
         coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name) order by p.name)
           from projects p where p.id in (select project_id from project_tools where tool_id = t.id
             union select project_id from database_moves where tool_id = t.id)), '[]') as projects
       from tool_accounts t where t.account_id = $1 order by t.created_at, t.id`,
      [person.id],
    );
    return {
      kinds: deps.hosts.map(
        ({ id, name, categories, selfHosted, signIn, keyPage, agent, sites }) => ({
          id,
          name,
          categories: [...categories],
          selfHosted,
          signIn: signIn ?? false,
          keyPage,
          reads: [
            ...new Set((agent?.tools ?? []).map((t) => t.reads)),
            // Its own test release (spec 025), read through Pono.
            ...(sites ? ['release'] : []),
          ],
        }),
      ),
      accounts: rows.rows.map((r): ToolAccount => ({
        id: r.id,
        kind: r.kind,
        // An adapter taken out of Pono leaves its accounts readable, and removable.
        categories: [...(deps.hosts.find((h) => h.id === r.kind)?.categories ?? [])],
        label: r.label,
        address: r.address,
        identity: r.identity,
        places: r.places,
        problem: r.problem,
        checkedAt: r.checked_at.toISOString(),
        projects: r.projects,
      })),
    };
  });
}

/** Connects an account: the key is tried at the tool first, and kept only when it answers (C1). */
export async function connectTool(
  deps: ToolsDeps,
  person: Person,
  input: unknown,
): Promise<{ id: string }> {
  const parsed = NewTool.safeParse(input);
  if (!parsed.success) throw new AppError('tool_invalid', 422);
  const host = hostOf(deps, parsed.data.kind);
  const address = host.selfHosted ? checkAddress(parsed.data.address) : null;
  if (host.selfHosted && !address) throw new AppError('tool_address_refused', 422);
  const key = keyOf(host.signIn ? parsed.data.user : '', parsed.data.key);
  const probe = await host.probe({ key, address }).catch(refuse);
  return withAccount(deps.db, person.id, async (c) => {
    const known = await c.query<{ label: string }>(
      'select label from tool_accounts where account_id = $1',
      [person.id],
    );
    if (known.rows.length >= TOOL_LIMIT) throw new AppError('tools_full', 409);
    const taken = known.rows.map((r) => r.label);
    const inserted = await c.query<{ id: string }>('select gen_random_uuid() as id');
    const id = inserted.rows[0]!.id;
    const label = freeLabel(parsed.data.label || host.name, taken);
    await c.query(
      `insert into tool_accounts (id, account_id, kind, label, address, sealed, identity, places)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        person.id,
        host.id,
        label,
        address,
        deps.vault.seal(key, sealContext(person.id, id)),
        probe.identity.slice(0, 200),
        JSON.stringify(probe.places),
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'tool.connected',
      subject: label,
      data: { kind: host.id },
    });
    return { id };
  });
}

/** Tries the key again, on the person's click: what the tool says now is kept and answered. */
export async function checkTool(deps: ToolsDeps, person: Person, id: string): Promise<void> {
  const row = await toolRow(deps.db, person, id);
  const result = await hostOf(deps, row.kind)
    .probe(accessOf(deps, row))
    .then((probe) => ({ probe, problem: null }))
    .catch((error) => ({ probe: null, problem: problemOf(error) }));
  await withAccount(deps.db, person.id, (c) =>
    c.query(
      `update tool_accounts set problem = $2, checked_at = now(),
         identity = coalesce($3, identity), places = coalesce($4::jsonb, places) where id = $1`,
      [
        row.id,
        result.problem,
        result.probe?.identity.slice(0, 200) ?? null,
        result.probe ? JSON.stringify(result.probe.places) : null,
      ],
    ),
  );
}

/**
 * Replaces the key (C10): tried first, and it must still reach every place the projects use, or
 * their databases and releases would be out of reach.
 */
export async function replaceKey(
  deps: ToolsDeps,
  person: Person,
  id: string,
  input: unknown,
): Promise<void> {
  const row = await toolRow(deps.db, person, id);
  const parsed = NewTool.pick({ key: true, user: true }).safeParse(input);
  if (!parsed.success) throw new AppError('tool_key_refused', 422);
  const host = hostOf(deps, row.kind);
  const key = keyOf(host.signIn ? parsed.data.user : '', parsed.data.key);
  const probe = await host.probe({ key, address: row.address }).catch(refuse);
  await withAccount(deps.db, person.id, async (c) => {
    const used = await c.query<{ place: string | null }>(
      `select place from project_tools where tool_id = $1 and place is not null
       union select place from database_moves where tool_id = $1`,
      [row.id],
    );
    if (used.rows.some((u) => !probe.places.some((p) => p.id === u.place)))
      throw new AppError('tool_other_account', 409);
    await c.query(
      `update tool_accounts set sealed = $2, identity = $3, places = $4, problem = null,
         checked_at = now() where id = $1`,
      [
        row.id,
        deps.vault.seal(key, sealContext(person.id, row.id)),
        probe.identity.slice(0, 200),
        JSON.stringify(probe.places),
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'tool.key_replaced',
      subject: row.label,
      data: { kind: row.kind },
    });
  });
}

/** Forgets an account. One that a project uses stays (C10): the console names the projects. */
export async function removeTool(deps: ToolsDeps, person: Person, id: string): Promise<void> {
  const row = await toolRow(deps.db, person, id);
  await withAccount(deps.db, person.id, async (c) => {
    const removed = await c.query(
      `delete from tool_accounts t where t.id = $1
         and not exists (select 1 from project_tools u where u.tool_id = t.id)
         and not exists (select 1 from database_moves v where v.tool_id = t.id)`,
      [row.id],
    );
    if (!removed.rowCount) throw new AppError('tool_in_use', 409);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'tool.removed',
      subject: row.label,
      data: { kind: row.kind },
    });
  });
}

interface ChoiceRow {
  category: Category;
  tool_id: string;
  place: string | null;
  sender: string | null;
  issued_id: string | null;
  page: string | null;
  agent_reads: boolean;
}

export async function choicesOf(
  db: Database,
  accountId: string,
  projectId: string,
): Promise<ChoiceRow[]> {
  return withAccount(db, accountId, async (c) => {
    const found = await c.query<ChoiceRow>(
      'select category, tool_id, place, sender, issued_id, page, agent_reads from project_tools where project_id = $1',
      [projectId],
    );
    return found.rows;
  });
}

export interface ChosenTool {
  category: Category;
  /** The adapter, for its logo; its name when Pono still knows it. */
  kind: string;
  name: string;
  /** The person's own label for the account. */
  account: string;
  page: string | null;
  /** What went wrong the last time the account was tried. */
  problem: string | null;
  chosenAt: Date;
}

/** The accounts a project chose, as noted here: no tool is called (spec 044). */
export async function chosenTools(
  deps: Pick<ToolsDeps, 'db' | 'hosts'>,
  accountId: string,
  projectId: string,
): Promise<ChosenTool[]> {
  const found = await withAccount(deps.db, accountId, (c) =>
    c.query<Omit<ChosenTool, 'name' | 'chosenAt'> & { chosen_at: Date }>(
      `select p.category, t.kind, t.label as account, p.page, t.problem, p.chosen_at
       from project_tools p join tool_accounts t on t.id = p.tool_id
       where p.project_id = $1 order by p.chosen_at, p.category`,
      [projectId],
    ),
  );
  return found.rows.map(({ chosen_at, ...row }) => ({
    ...row,
    name: deps.hosts.find((h) => h.id === row.kind)?.name ?? row.kind,
    chosenAt: chosen_at,
  }));
}

/** What a project uses in each category. */
export async function projectTools(
  deps: Pick<ToolsDeps, 'db'>,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<ProjectToolsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const rows = await choicesOf(deps.db, person.id, project.id);
  return {
    choices: TOOL_CATEGORIES.flatMap((category) => {
      const row = rows.find((r) => r.category === category);
      return row
        ? [
            {
              category,
              tool: row.tool_id,
              place: row.place,
              sender: row.sender,
              page: row.page,
              agentReads: row.agent_reads,
            },
          ]
        : [];
    }),
  };
}

export async function saveChoice(
  deps: ToolsDeps,
  person: Person,
  project: { id: string; slug: string },
  category: Category,
  tool: ToolRow,
  choice: {
    place: string;
    sender?: string | null;
    issuedId?: string | undefined;
    page?: string | undefined;
  },
) {
  await withAccount(deps.db, person.id, async (c) => {
    await c.query(
      `insert into project_tools (project_id, account_id, category, tool_id, place, sender, issued_id, page)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (project_id, category) do update set tool_id = excluded.tool_id,
         place = excluded.place, sender = excluded.sender, issued_id = excluded.issued_id,
         page = excluded.page, chosen_at = now()`,
      [
        project.id,
        person.id,
        category,
        tool.id,
        choice.place,
        choice.sender ?? null,
        choice.issuedId ?? null,
        choice.page ?? null,
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.tool_chosen',
      subject: project.slug,
      data: { category, tool: tool.label },
    });
  });
}

/** Undoes what a choice made at its tool; a tool that does not answer never blocks. */
async function closeChoice(deps: ToolsDeps, accountId: string, choice: ChoiceRow): Promise<void> {
  if (!choice.issued_id) return;
  try {
    const row = await toolRow(deps.db, { id: accountId }, choice.tool_id);
    await hostOf(deps, row.kind).opens?.[choice.category]?.close?.(
      accessOf(deps, row),
      choice.issued_id,
    );
  } catch (error) {
    deps.onFailure?.('tool_revoke_failed', error);
  }
}

/** Whether an account's tool serves a category. */
const serves = (deps: Pick<ToolsDeps, 'hosts'>, tool: ToolRow, category: Category): boolean =>
  hostOf(deps, tool.kind).categories.includes(category);

/**
 * Chooses the account a project uses in a category. One way for all (spec 045): the place, what the
 * tool opens there, its values given to the application, then the choice.
 */
export async function chooseTool(
  deps: ToolsDeps,
  person: Person,
  slug: string,
  category: Category,
  input: unknown,
): Promise<void> {
  // The databases exist from the creation on: taking them from Pono is `takeDatabases` (spec 030).
  if (category === 'database') throw new AppError('tool_database_fixed', 409);
  const parsed = ToolChoice.safeParse(input);
  if (!parsed.success) throw new AppError('tool_invalid', 422);
  const project = await findProject(deps.db, person.id, slug);
  const tool = await toolRow(deps.db, person, parsed.data.tool);
  if (!serves(deps, tool, category)) throw new AppError('tool_invalid', 422);
  if (category === 'hosting' && (await deps.siteExists?.(project.id)))
    throw new AppError('tool_site_exists', 409);

  const gives = GIVES[category];
  const sender = gives?.by === 'sender' ? (parsed.data.sender ?? '').trim() : null;
  const place =
    sender === null ? placeFor(tool.places, parsed.data.place) : senderPlace(tool.places, sender);
  if (!place)
    throw new AppError(sender === null ? 'tool_place_missing' : 'tool_sender_refused', 422);
  if (!gives) return saveChoice(deps, person, project, category, tool, { place: place.id });

  const opening = hostOf(deps, tool.kind).opens?.[category];
  if (!opening) throw new AppError('tool_invalid', 422);
  const before = (await choicesOf(deps.db, person.id, project.id)).find(
    (c) => c.category === category,
  );
  const access = accessOf(deps, tool);
  const opened = await opening
    .open(access, {
      name: `pono-${project.slug}`,
      place: place.id,
      domain: (await deps.liveHost?.(project.id)) ?? null,
      sender,
    })
    .catch(refuse);
  const there = opened.place ?? place;
  try {
    const given = Object.entries(gives.names).map(([slot, name]) => {
      const value = opened.values[slot];
      // All of them or none: the values the application has stay whole.
      if (!value) throw new AppError('tool_unreachable', 422);
      return { name, ...value };
    });
    for (const secret of given) {
      for (const scope of gives.scopes)
        await setSecret(deps.secrets, person, slug, { ...secret, scope });
    }
    await saveChoice(deps, person, project, category, tool, {
      place: there.id,
      sender,
      issuedId: opened.issuedId,
      page: opened.page,
    });
  } catch (error) {
    if (opened.issuedId) await opening.close?.(access, opened.issuedId).catch(() => undefined);
    throw error;
  }
  // Something new was made in the account: it is one of its places from now on.
  if (!tool.places.some((p) => p.id === there.id))
    await withAccount(deps.db, person.id, (c) =>
      c.query('update tool_accounts set places = places || $2::jsonb where id = $1', [
        tool.id,
        JSON.stringify([there]),
      ]),
    );
  if (before) await closeChoice(deps, person.id, before);
}

/** The project stops using an account; what was made for it goes with its secrets. */
export async function leaveTool(
  deps: ToolsDeps,
  person: Person,
  slug: string,
  category: Category,
): Promise<void> {
  if (category === 'database') throw new AppError('tool_database_fixed', 409);
  const project = await findProject(deps.db, person.id, slug);
  if (category === 'hosting' && (await deps.siteExists?.(project.id)))
    throw new AppError('tool_site_exists', 409);
  const choice = (await choicesOf(deps.db, person.id, project.id)).find(
    (c) => c.category === category,
  );
  if (!choice) throw new AppError('not_found', 404);
  await closeChoice(deps, person.id, choice);
  const gives = GIVES[category];
  const given = Object.values(gives?.names ?? {}).flatMap((name) =>
    (gives?.scopes ?? []).map((scope) => ({ name, scope })),
  );
  for (const { name, scope } of given)
    await removeSecret(deps.secrets, person, slug, { name, scope }).catch((error) => {
      // The person may have removed it already.
      if (!(error instanceof AppError && error.code === 'not_found')) throw error;
    });
  await withAccount(deps.db, person.id, async (c) => {
    await c.query('delete from project_tools where project_id = $1 and category = $2', [
      project.id,
      category,
    ]);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.tool_left',
      subject: project.slug,
      data: { category },
    });
  });
}

/** A project is being deleted: what its tools made for it goes first (C9). */
export async function forgetProjectTools(
  deps: ToolsDeps,
  input: { accountId: string; projectId: string },
): Promise<void> {
  for (const choice of await choicesOf(deps.db, input.accountId, input.projectId))
    await closeChoice(deps, input.accountId, choice);
}

/**
 * A new project takes its databases on the person's own account (C7): checked before anything is
 * created, then fixed.
 */
export async function chooseDatabase(
  deps: ToolsDeps,
  person: Person,
  project: { id: string; slug: string },
  input: { tool: string; place?: string | null | undefined },
): Promise<void> {
  const tool = await toolRow(deps.db, person, input.tool);
  if (!serves(deps, tool, 'database')) throw new AppError('tool_invalid', 422);
  const place = placeFor(tool.places, input.place);
  if (!place) throw new AppError('tool_place_missing', 422);
  await saveChoice(deps, person, project, 'database', tool, { place: place.id });
}

export interface DatabaseAccess extends ToolAccess {
  kind: string;
  place: string;
}

/**
 * The account a project's databases live on, found from the project or from one of its databases;
 * null means Pono's own. For the database hosts only, never an answer of the API.
 */
export async function databaseAccess(
  deps: Pick<ToolsDeps, 'db' | 'vault'>,
  of: { projectId: string } | { databaseId: string },
): Promise<DatabaseAccess | null> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<ToolRow & { place: string }>(
      'projectId' in of
        ? `select t.*, u.place from project_tools u join tool_accounts t on t.id = u.tool_id
           where u.category = 'database' and u.project_id = $1`
        : // Half-way to the person's account (spec 030), only the databases already there.
          `select t.*, u.place from (
             select tool_id, place from project_tools where category = 'database' and project_id =
               (select r.project_id from project_resources r where r.external_id = $1
                and r.step in ('database_production', 'database_staging') limit 1)
             union all select tool_id, place from database_moves where $1 = any (moved)
           ) u join tool_accounts t on t.id = u.tool_id limit 1`,
      ['projectId' in of ? of.projectId : of.databaseId],
    );
    return found.rows[0];
  });
  return row ? { ...accessOf(deps, row), kind: row.kind, place: row.place } : null;
}

/** Where a project is released (spec 025). The key never leaves Pono's server. */
export interface ProjectHosting {
  toolId: string;
  kind: string;
  /** The host's name, and the person's own label for the account. */
  name: string;
  label: string;
  place: string;
  placeName: string;
  agentReads: boolean;
  access: ToolAccess;
  sites: SiteHost;
}

/** The hosting account a project chose; null when none, or when its kind makes no site. */
export async function projectHosting(
  deps: Pick<ToolsDeps, 'db' | 'vault' | 'hosts'>,
  projectId: string,
): Promise<ProjectHosting | null> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<ToolRow & { place: string; agent_reads: boolean }>(
      `select t.*, u.place, u.agent_reads from project_tools u
       join tool_accounts t on t.id = u.tool_id
       where u.project_id = $1 and u.category = 'hosting'`,
      [projectId],
    );
    return found.rows[0];
  });
  const host = row && deps.hosts.find((h) => h.id === row.kind);
  if (!row || !host?.sites) return null;
  return {
    toolId: row.id,
    kind: row.kind,
    name: host.name,
    label: row.label,
    place: row.place,
    placeName: row.places.find((p) => p.id === row.place)?.name ?? '',
    agentReads: row.agent_reads,
    access: accessOf(deps, row),
    sites: host.sites,
  };
}

/** Where the person sees the errors of a project at their own tracker; null when none (spec 028b). */
export async function projectTracker(
  deps: Pick<ToolsDeps, 'db' | 'hosts'>,
  projectId: string,
): Promise<{ name: string; page: string } | null> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ kind: string; page: string | null }>(
      `select t.kind, u.page from project_tools u join tool_accounts t on t.id = u.tool_id
       where u.project_id = $1 and u.category = 'errors'`,
      [projectId],
    );
    return found.rows[0];
  });
  return row?.page ? { name: hostOf(deps, row.kind).name, page: row.page } : null;
}

/** What the audience tools Pono knows would measure, each figure with the tools that give it (spec 042). */
export function offeredMeasures(deps: Pick<ToolsDeps, 'hosts'>) {
  const offered = new Map<
    string,
    { measure: ProjectAudience['measures'][number]; tools: string[] }
  >();
  for (const { name, audience } of deps.hosts)
    for (const measure of audience?.measures ?? []) {
      const known = offered.get(measure.key);
      if (known) known.tools.push(name);
      else offered.set(measure.key, { measure, tools: [name] });
    }
  return [...offered.values()];
}

/** The audience tool a project chose, ready to be read (spec 041); null when none. */
export interface ProjectAudience {
  name: string;
  page: string | null;
  /** The account and its site: figures read elsewhere are not those of this project any more. */
  source: string;
  chosenAt: Date;
  measures: readonly Measure[];
  read(now: MeasurePeriod, before: MeasurePeriod): Promise<MeasureReading>;
}

export async function projectAudience(
  deps: Pick<ToolsDeps, 'db' | 'vault' | 'hosts'>,
  projectId: string,
): Promise<ProjectAudience | null> {
  const row = await withSystem(deps.db, async (c) => {
    const found = await c.query<
      ToolRow & { place: string; page: string | null; chosen_at: Date; slug: string }
    >(
      `select t.*, u.place, u.page, u.chosen_at, p.slug from project_tools u
       join tool_accounts t on t.id = u.tool_id join projects p on p.id = u.project_id
       where u.project_id = $1 and u.category = 'audience'`,
      [projectId],
    );
    return found.rows[0];
  });
  const host = row && deps.hosts.find((h) => h.id === row.kind);
  if (!row || !host?.audience) return null;
  const { audience } = host;
  return {
    name: host.name,
    page: row.page,
    source: `${row.id} ${row.place}`,
    chosenAt: row.chosen_at,
    measures: audience.measures,
    read: (now, before) =>
      audience.read(accessOf(deps, row), {
        name: `pono-${row.slug}`,
        place: row.place,
        now,
        before,
      }),
  };
}
