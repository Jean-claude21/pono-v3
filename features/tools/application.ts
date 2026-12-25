import {
  TOOL_CATEGORIES,
  type ProjectToolsResponse,
  type ToolAccount,
  type ToolsResponse,
} from '@pono/contracts';
import {
  AppError,
  recordJournal,
  withAccount,
  type Database,
  type SignedIn,
  type Vault,
} from '@pono/platform';
import { findProject } from '@pono/projects';
import { removeSecret, setSecret, type SecretsDeps } from '@pono/secrets';
import {
  checkAddress,
  freeLabel,
  GIVES,
  keyOf,
  keysOf,
  NewTool,
  placeFor,
  sealContext,
  senderPlace,
  TOOL_LIMIT,
  ToolChoice,
  type Category,
  type Mode,
  type Place,
  type Scope,
} from './domain.ts';
import {
  TOOL_PROBLEMS,
  type Opened,
  type Opening,
  type ToolAccess,
  type ToolHost,
  type ToolProbe,
  type ToolProblem,
} from './ports.ts';
import { gesturesOf, type Gesture } from './gestures.ts';
import { freshAccess, leaveServer } from './sign-in.ts';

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
  /** Where the project's versions answer, once they do (spec 047). */
  addresses?: (projectId: string) => Promise<Partial<Record<Scope, string>>>;
  /** The name of the site everyone sees, once there is one (spec 041). */
  liveHost?: (projectId: string) => Promise<string | null>;
  /** Pono's own account lets a database go (spec 030); what the other account accepts it with. */
  offerDatabase?: (databaseId: string) => Promise<string>;
  /** The agent asked something at a server (spec 048): the person may be away. */
  onAsked?: (event: { accountId: string; askId: string }) => Promise<unknown>;
  /** The person answered a request of the agent (spec 049). */
  onAnswered?: (projectId: string) => Promise<unknown>;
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
  /** The site where the person signed in, instead of a key (spec 048b). */
  signed_in: string | null;
  identity: string;
  places: Place[];
  modes: Mode[];
  gestures: Gesture[] | null;
  problem: ToolProblem | null;
  checked_at: Date;
}

export function problemOf(error: unknown): ToolProblem {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'address_refused') return 'tool_address_refused';
  return TOOL_PROBLEMS.find((p) => p === code) ?? 'tool_unreachable';
}

export const refuse = (error: unknown): never => {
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

/** What opens an account as it is kept; a token may be about to end: servers go by `freshAccess`. */
export const accessOf = (deps: Pick<ToolsDeps, 'vault'>, row: ToolRow): ToolAccess => {
  const kept = deps.vault.open(row.sealed, sealContext(row.account_id, row.id));
  return {
    key: row.signed_in ? (JSON.parse(kept) as SignedIn).access : kept,
    address: row.address,
  };
};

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
      Omit<ToolRow, 'sealed' | 'gestures'> & {
        gestures: ToolAccount['gestures'];
        projects: { slug: string; name: string }[];
      }
    >(
      `select t.id, t.account_id, t.kind, t.label, t.address, t.identity, t.places, t.modes,
         t.problem, t.checked_at, t.signed_in,
         case when t.gestures is not null then (select jsonb_build_object(
           'read', count(*) filter (where g->>'kind' = 'read'),
           'write', count(*) filter (where g->>'kind' = 'write'),
           'delete', count(*) filter (where g->>'kind' = 'delete'))
           from jsonb_array_elements(t.gestures) g) end as gestures,
         coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name) order by p.name)
           from projects p where p.id in (select project_id from project_tools where tool_id = t.id
             union select project_id from project_servers where tool_id = t.id
             union select project_id from database_moves where tool_id = t.id)), '[]') as projects
       from tool_accounts t where t.account_id = $1 order by t.created_at, t.id`,
      [person.id],
    );
    return {
      kinds: deps.hosts.map(
        ({
          id,
          name,
          categories,
          selfHosted,
          signIn,
          keyless,
          testKey,
          keyPage,
          agent,
          sites,
        }) => ({
          id,
          name,
          categories: [...categories],
          selfHosted,
          signIn: signIn ?? false,
          keyless: keyless ?? false,
          testKey: testKey ?? false,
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
        modes: r.modes,
        gestures: r.gestures,
        signedIn: r.signed_in,
        problem: r.problem,
        checkedAt: r.checked_at.toISOString(),
        projects: r.projects,
      })),
    };
  });
}

/** What is sealed for a kind of tool; empty when nothing was given. `before`: what it replaces. */
function keyGiven(
  host: ToolHost,
  given: { user: string; key: string; testKey: string },
  before?: string,
): string {
  if (host.testKey) return given.key || given.testKey ? keysOf(given, before) : '';
  return given.key ? keyOf(host.signIn ? given.user : '', given.key) : '';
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
  const address = host.selfHosted ? checkAddress(parsed.data.address, Boolean(host.server)) : null;
  if (host.selfHosted && !address) throw new AppError('tool_address_refused', 422);
  const key = keyGiven(host, parsed.data);
  if (!key && !host.keyless) throw new AppError('tool_invalid', 422);
  const probe = await host.probe({ key, address }).catch(refuse);
  return keepTool(deps, person, { host, label: parsed.data.label, address, key, probe });
}

/** Keeps an account that answered: a new one, or the one signed in at again (`again`). */
export async function keepTool(
  deps: Pick<ToolsDeps, 'db' | 'vault'>,
  person: Person,
  given: {
    host: ToolHost;
    label: string;
    address: string | null;
    key: string;
    probe: ToolProbe;
    signedIn?: string;
    again?: string | null;
  },
): Promise<{ id: string }> {
  const { host, address, probe, signedIn = null } = given;
  return withAccount(deps.db, person.id, async (c) => {
    const known = await c.query<{ id: string; label: string; gestures: Gesture[] | null }>(
      'select id, label, gestures from tool_accounts where account_id = $1',
      [person.id],
    );
    const former = known.rows.find((r) => r.id === given.again);
    if (given.again && !former) throw new AppError('not_found', 404);
    if (!former && known.rows.length >= TOOL_LIMIT) throw new AppError('tools_full', 409);
    const id =
      former?.id ?? (await c.query<{ id: string }>('select gen_random_uuid() as id')).rows[0]!.id;
    const label =
      former?.label ??
      freeLabel(
        given.label || (host.server ? probe.identity : host.name),
        known.rows.map((r) => r.label),
      );
    await c.query(
      `insert into tool_accounts (id, account_id, kind, label, address, sealed, identity, places, modes,
         gestures, signed_in) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       on conflict (id) do update set sealed = excluded.sealed, identity = excluded.identity,
         gestures = excluded.gestures, signed_in = excluded.signed_in, problem = null,
         checked_at = now()`,
      [
        id,
        person.id,
        host.id,
        label,
        address,
        deps.vault.seal(given.key, sealContext(person.id, id)),
        probe.identity.slice(0, 200),
        JSON.stringify(probe.places),
        probe.modes ?? [],
        probe.gestures ? JSON.stringify(gesturesOf(probe.gestures, former?.gestures ?? [])) : null,
        signedIn,
      ],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: former ? 'tool.signed_in_again' : 'tool.connected',
      subject: label,
      data: { kind: host.id, ...(signedIn ? { site: signedIn } : {}) },
    });
    return { id };
  });
}

/** Tries the key again, on the person's click: what the tool says now is kept and answered. */
export async function checkTool(deps: ToolsDeps, person: Person, id: string): Promise<void> {
  const row = await toolRow(deps.db, person, id);
  const host = hostOf(deps, row.kind);
  const result = await freshAccess(deps, row)
    .then((access) =>
      host.probe(access).catch(async (error: { code?: string }) => {
        // A token ended before its time: once more with a new one.
        if (!row.signed_in || error.code !== 'tool_key_refused') throw error;
        return host.probe(await freshAccess(deps, row, access.key));
      }),
    )
    .then((probe) => ({ probe, problem: null }))
    .catch((error) => ({ probe: null, problem: problemOf(error) }));
  await withAccount(deps.db, person.id, (c) =>
    c.query(
      `update tool_accounts set problem = $2, checked_at = now(),
         identity = coalesce($3, identity), places = coalesce($4::jsonb, places),
         modes = coalesce($5, modes), gestures = coalesce($6::jsonb, gestures) where id = $1`,
      [
        row.id,
        result.problem,
        result.probe?.identity.slice(0, 200) ?? null,
        result.probe ? JSON.stringify(result.probe.places) : null,
        result.probe ? (result.probe.modes ?? []) : null,
        result.probe?.gestures
          ? JSON.stringify(gesturesOf(result.probe.gestures, row.gestures ?? []))
          : null,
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
  const parsed = NewTool.pick({ key: true, testKey: true, user: true }).safeParse(input);
  const host = hostOf(deps, row.kind);
  const key = parsed.success ? keyGiven(host, parsed.data, accessOf(deps, row).key) : '';
  if (!key) throw new AppError('tool_key_refused', 422);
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
      `update tool_accounts set sealed = $2, identity = $3, places = $4, modes = $5,
         gestures = $6, problem = null, signed_in = null, checked_at = now() where id = $1`,
      [
        row.id,
        deps.vault.seal(key, sealContext(person.id, row.id)),
        probe.identity.slice(0, 200),
        JSON.stringify(probe.places),
        probe.modes ?? [],
        probe.gestures ? JSON.stringify(gesturesOf(probe.gestures, row.gestures ?? [])) : null,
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
  await giveKeyAgain(deps, person, row);
}

/** The applications that hold this account's own key receive the new one (spec 047). */
async function giveKeyAgain(deps: ToolsDeps, person: Person, former: ToolRow): Promise<void> {
  const tool = await toolRow(deps.db, person, former.id);
  const { opens } = hostOf(deps, tool.kind);
  const uses = await withAccount(deps.db, person.id, async (c) => {
    const found = await c.query<ChoiceRow & { project_id: string; slug: string }>(
      `select u.*, t.modes, p.slug from project_tools u join projects p on p.id = u.project_id
       join tool_accounts t on t.id = u.tool_id
       where u.tool_id = $1`,
      [tool.id],
    );
    return found.rows;
  });
  for (const use of uses) {
    const opening = opens?.[use.category];
    if (!opening?.holdsKey) continue;
    const opened = await opening
      .open(accessOf(deps, tool), {
        name: `pono-${use.slug}`,
        place: use.place ?? '',
        domain: (await deps.liveHost?.(use.project_id)) ?? null,
        sender: use.sender,
      })
      .catch(refuse);
    await give(deps, person, use.slug, use.category, opened);
    // The new key may be another account's: it calls the application itself, the former no longer.
    await removeBells(deps, opening, accessOf(deps, former), use.bells);
    await withAccount(deps.db, person.id, (c) =>
      c.query("update project_tools set bells = '{}' where project_id = $1 and category = $2", [
        use.project_id,
        use.category,
      ]),
    );
    await setBells(deps, person.id, use.project_id);
  }
}

/** Forgets an account. One that a project uses stays (C10): the console names the projects. */
export async function removeTool(deps: ToolsDeps, person: Person, id: string): Promise<void> {
  const row = await toolRow(deps.db, person, id);
  await withAccount(deps.db, person.id, async (c) => {
    const removed = await c.query(
      `delete from tool_accounts t where t.id = $1
         and not exists (select 1 from project_tools u where u.tool_id = t.id)
         and not exists (select 1 from project_servers s where s.tool_id = t.id)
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
  await leaveServer(deps, row);
}

type Bells = Partial<Record<Scope, { url: string; id: string | null }>>;

interface ChoiceRow {
  category: Category;
  tool_id: string;
  place: string | null;
  sender: string | null;
  issued_id: string | null;
  page: string | null;
  agent_reads: boolean;
  /** The addresses the tool calls, by scope; `id` at the tool, null when it would not. */
  bells: Bells;
  /** The keys its account holds, for a tool with two. */
  modes: Mode[];
}

export async function choicesOf(
  db: Database,
  accountId: string,
  projectId: string,
): Promise<ChoiceRow[]> {
  return withAccount(db, accountId, async (c) => {
    const found = await c.query<ChoiceRow>(
      `select u.category, u.tool_id, u.place, u.sender, u.issued_id, u.page, u.agent_reads, u.bells,
         t.modes
       from project_tools u join tool_accounts t on t.id = u.tool_id where u.project_id = $1`,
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
  /** The keys the account holds, for a tool with two (spec 047). */
  modes: Mode[];
  /** The names under which the application received what the tool opened. */
  gives: string[];
  chosenAt: Date;
}

/** The accounts a project chose, as noted here: no tool is called (spec 044). */
export async function chosenTools(
  deps: Pick<ToolsDeps, 'db' | 'hosts'>,
  accountId: string,
  projectId: string,
): Promise<ChosenTool[]> {
  const found = await withAccount(deps.db, accountId, (c) =>
    c.query<Omit<ChosenTool, 'name' | 'gives' | 'chosenAt'> & { chosen_at: Date }>(
      `select p.category, t.kind, t.label as account, p.page, t.problem, t.modes, p.chosen_at
       from project_tools p join tool_accounts t on t.id = p.tool_id
       where p.project_id = $1 order by p.chosen_at, p.category`,
      [projectId],
    ),
  );
  return found.rows.map(({ chosen_at, ...row }) => ({
    ...row,
    name: deps.hosts.find((h) => h.id === row.kind)?.name ?? row.kind,
    gives: Object.values(GIVES[row.category]?.names ?? {}),
    chosenAt: chosen_at,
  }));
}

/** The addresses a tool of this category must call, one per version that answers and has its key. */
const bellsOf = (
  { category, modes }: Pick<ChoiceRow, 'category' | 'modes'>,
  sites: Partial<Record<Scope, string>>,
) => {
  const gives = GIVES[category];
  return (gives?.bell ? gives.scopes : []).flatMap((scope) => {
    const site = modes.includes(scope === 'production' ? 'live' : 'test') && sites[scope];
    return site ? [{ scope, url: `${site.replace(/\/$/, '')}${gives!.bell}` }] : [];
  });
};

/** What a project uses in each category. */
export async function projectTools(
  deps: Pick<ToolsDeps, 'db' | 'addresses'>,
  person: Pick<Person, 'id'>,
  slug: string,
): Promise<ProjectToolsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const rows = await choicesOf(deps.db, person.id, project.id);
  const sites = rows.some((r) => GIVES[r.category]?.bell)
    ? ((await deps.addresses?.(project.id)) ?? {})
    : {};
  const misses = await withAccount(deps.db, person.id, (c) =>
    c.query<ProjectToolsResponse['missed'][number]>(
      'select category, kind, problem from stack_misses where project_id = $1',
      [project.id],
    ),
  );
  return {
    missed: misses.rows.filter((r) => !rows.some((chosen) => chosen.category === r.category)),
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
              bells: bellsOf(row, sites).map(({ scope, url }) => ({
                scope,
                url,
                set: row.bells[scope]?.url === url && row.bells[scope].id !== null,
              })),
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
         place = excluded.place, sender = excluded.sender, issued_id = excluded.issued_id, bells = '{}',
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
    await c.query('delete from stack_misses where project_id = $1 and category = $2', [
      project.id,
      category,
    ]);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.tool_chosen',
      subject: project.slug,
      data: { category, tool: tool.label },
    });
  });
}

/** The tool stops calling the application; one that does not answer never blocks. */
async function removeBells(
  deps: ToolsDeps,
  opening: Opening | undefined,
  access: ToolAccess,
  bells: Bells,
): Promise<void> {
  for (const [scope, made] of Object.entries(bells))
    if (made.id)
      await opening?.bell
        ?.remove(access, { scope: scope as Scope, id: made.id })
        .catch((error: unknown) => deps.onFailure?.('tool_revoke_failed', error));
}

/** Undoes what a choice made at its tool; a tool that does not answer never blocks. */
async function closeChoice(deps: ToolsDeps, accountId: string, choice: ChoiceRow): Promise<void> {
  if (!choice.issued_id && !Object.keys(choice.bells).length) return;
  try {
    const row = await toolRow(deps.db, { id: accountId }, choice.tool_id);
    const opening = hostOf(deps, row.kind).opens?.[choice.category];
    const access = accessOf(deps, row);
    await removeBells(deps, opening, access, choice.bells);
    if (choice.issued_id) await opening?.close?.(access, choice.issued_id);
  } catch (error) {
    deps.onFailure?.('tool_revoke_failed', error);
  }
}

/** Gives the application what a tool opened: all of it or nothing, each version its own. */
async function give(
  deps: ToolsDeps,
  person: Person,
  slug: string,
  category: Category,
  opened: Opened,
): Promise<void> {
  const gives = GIVES[category];
  if (!gives) return;
  const given = Object.entries(gives.names).flatMap(([slot, name]) => {
    const found = opened.values[slot];
    if (!found) throw new AppError('tool_unreachable', 422);
    const { value, ...rest } = found;
    return gives.scopes.map((scope) => ({
      name,
      scope,
      ...rest,
      value: typeof value === 'string' ? value : value[scope],
    }));
  });
  for (const { value, ...secret } of given)
    if (value === undefined) await dropSecret(deps, person, slug, secret);
    else await setSecret(deps.secrets, person, slug, { ...secret, value });
}

async function dropSecret(
  deps: ToolsDeps,
  person: Person,
  slug: string,
  { name, scope }: { name: string; scope: Scope },
): Promise<void> {
  await removeSecret(deps.secrets, person, slug, { name, scope }).catch((error) => {
    // The person may have removed it already.
    if (!(error instanceof AppError && error.code === 'not_found')) throw error;
  });
}

/**
 * The tools that must call the application learn its addresses (spec 047): after a choice, a new key,
 * and each time a version answers. Set once per address; a tool that refuses leaves it to the person.
 */
export async function setBells(
  deps: ToolsDeps,
  accountId: string,
  projectId: string,
): Promise<void> {
  const rows = (await choicesOf(deps.db, accountId, projectId)).filter(
    (r) => GIVES[r.category]?.bell,
  );
  if (!rows.length) return;
  const sites = (await deps.addresses?.(projectId)) ?? {};
  for (const row of rows) {
    const tool = await toolRow(deps.db, { id: accountId }, row.tool_id);
    const opening = hostOf(deps, tool.kind).opens?.[row.category];
    const bell = opening?.bell;
    if (!bell) continue;
    const access = accessOf(deps, tool);
    for (const { scope, url } of bellsOf(row, sites)) {
      const before = row.bells[scope];
      if (before?.id && before.url === url) continue;
      const id = await bell.set(access, { scope, url }).catch((error: unknown) => {
        deps.onFailure?.('tool_bell_failed', error);
        return null;
      });
      await withAccount(deps.db, accountId, (c) =>
        c.query(
          `update project_tools set bells = bells || $3::jsonb
           where project_id = $1 and category = $2`,
          [projectId, row.category, JSON.stringify({ [scope]: { url, id } })],
        ),
      );
      if (before) await removeBells(deps, opening, access, { [scope]: before });
    }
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
    await give(deps, person, slug, category, opened);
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
  await setBells(deps, person.id, project.id);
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
  for (const name of Object.values(gives?.names ?? {}))
    for (const scope of gives?.scopes ?? []) await dropSecret(deps, person, slug, { name, scope });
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
