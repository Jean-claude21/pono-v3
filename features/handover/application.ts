import { createHash, randomBytes } from 'node:crypto';
import type { HandoverResponse } from '@pono/contracts';
import {
  AppError,
  recordJournal,
  withAccount,
  withSystem,
  type Database,
  type DatabaseCopies,
  type Vault,
} from '@pono/platform';
import {
  databaseAddress,
  findProject,
  forgetProject,
  namesProject,
  resources,
} from '@pono/projects';
import { projectSites, releasesSettled, type ReleasesDeps } from '@pono/releases';
import { listSecrets, type SecretsDeps } from '@pono/secrets';
import { databaseMove, listTools, projectTools, type ToolsDeps } from '@pono/tools';
import { copyName, LINK_MINUTES, sheetText, STAGES, type Language, type Stage } from './domain.ts';

export interface HandoverDeps {
  db: Database;
  vault: Vault;
  publicUrl: string;
  tools: ToolsDeps;
  secrets: SecretsDeps;
  releases: Pick<ReleasesDeps, 'db' | 'watch'>;
  /** Copies of the databases; absent, none can be downloaded. */
  copies?: DatabaseCopies & { full(): boolean };
  /**
   * What Pono itself keeps running for the project: its sandbox, its mirror. Throws `work_running`
   * while an agent works. Nothing at the person's own accounts.
   */
  beforeLeave?: (input: {
    accountId: string;
    projectId: string;
    repository: string | null;
  }) => Promise<void>;
}

export interface Person {
  id: string;
  login: string;
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

async function read(deps: HandoverDeps, person: Person, slug: string) {
  const project = await findProject(deps.db, person.id, slug);
  const [made, tools, chosen, move, online, keys] = await Promise.all([
    resources(deps.db, person.id, project.id),
    listTools(deps.tools, person),
    projectTools(deps.tools, person, slug),
    databaseMove(deps.db, person.id, project.id),
    projectSites(deps.releases, person.id, project.id),
    listSecrets(deps.secrets, person, slug),
  ]);
  const repository = made.find((r) => r.step === 'repository');
  const taken = chosen.choices.find((c) => c.category === 'database')?.tool;
  const account = (id: string | undefined) => tools.accounts.find((a) => a.id === id);
  const page = (tool: string, id: string) =>
    deps.tools.hosts.find((h) => h.id === account(tool)?.kind)?.databases?.page(id) ?? null;
  const facts: HandoverResponse = {
    repository:
      repository?.externalId && repository.url
        ? { name: repository.externalId, url: repository.url }
        : null,
    databases: STAGES.flatMap((stage) => {
      const id = made.find((r) => r.step === `database_${stage}`)?.externalId;
      if (!id) return [];
      const tool = taken ?? (move?.moved.includes(id) ? move.tool : undefined);
      return [
        {
          stage,
          owner: tool ? 'person' : 'pono',
          account: account(tool)?.label ?? null,
          page: tool ? page(tool, id) : null,
        } as const,
      ];
    }),
    moving:
      !taken && move?.moved.length
        ? { tool: move.tool, place: move.place, account: account(move.tool)?.label ?? '' }
        : null,
    sites: online.sites,
    domain: online.domain,
    keys: keys.secrets.map(({ name, scope }) => ({ name, scope })),
    accounts: tools.accounts
      .filter(
        (a) =>
          a.categories.includes('database') &&
          a.places.length > 0 &&
          deps.tools.hosts.some((h) => h.id === a.kind && h.databases),
      )
      .map((a) => ({ tool: a.id, label: a.label, places: a.places })),
    copies: Boolean(deps.copies),
  };
  return { project, facts, variables: online.variables };
}

/** Whose each thing of the project is, as it is now. */
export async function readHandover(
  deps: HandoverDeps,
  person: Person,
  slug: string,
): Promise<HandoverResponse> {
  return (await read(deps, person, slug)).facts;
}

/** The sheet for whoever takes the project over, in Markdown. */
export async function handoverSheet(
  deps: HandoverDeps,
  person: Person,
  slug: string,
  language: Language,
): Promise<string> {
  const { project, facts, variables } = await read(deps, person, slug);
  return sheetText(
    {
      name: project.name,
      idea: project.idea,
      day: new Date().toISOString().slice(0, 10),
      starter: project.starter === 'app',
      variables,
      ...facts,
    },
    language,
  );
}

/** A link to a copy of one database: it works once, for ten minutes. The database opens first. */
export async function copyLink(
  deps: HandoverDeps,
  person: Person,
  slug: string,
  asked: unknown,
): Promise<string> {
  const stage = STAGES.find((s) => s === asked);
  if (!stage) throw new AppError('copy_invalid', 422);
  const project = await findProject(deps.db, person.id, slug);
  if (!deps.copies) throw new AppError('copy_unavailable', 503);
  const address = await databaseAddress(deps, person.id, project.id, `database_${stage}`);
  if (!address) throw new AppError('copy_no_database', 409);
  // The reason may quote the address: only the fact is told.
  await deps.copies.check(address).catch(() => {
    throw new AppError('copy_unreachable', 422);
  });
  const token = randomBytes(32).toString('base64url');
  await withAccount(deps.db, person.id, async (c) => {
    await c.query('delete from copy_links where project_id = $1 and expires_at < now()', [
      project.id,
    ]);
    await c.query(
      `insert into copy_links (token_hash, account_id, project_id, stage, expires_at)
       values ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
      [hash(token), person.id, project.id, stage, LINK_MINUTES],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'project.copy_asked',
      subject: project.slug,
      data: { stage },
    });
  });
  return `${deps.publicUrl.replace(/\/$/, '')}/v1/copies/${token}`;
}

/** The copy behind a link; the link is spent. Unknown, spent or late: `not_found`. */
export async function openCopy(
  deps: HandoverDeps,
  token: string,
): Promise<{ name: string; body: ReadableStream<Uint8Array> }> {
  if (!deps.copies) throw new AppError('copy_unavailable', 503);
  // Said before the link is spent: it can be opened again in a moment.
  if (deps.copies.full()) throw new AppError('copy_busy', 429);
  const found = await withSystem(deps.db, (c) =>
    c.query<{ account_id: string; project_id: string; stage: Stage; slug: string }>(
      `delete from copy_links l using projects p
       where l.token_hash = $1 and l.expires_at > now() and p.id = l.project_id
       returning l.account_id, l.project_id, l.stage, p.slug`,
      [hash(token)],
    ),
  );
  const link = found.rows[0];
  if (!link) throw new AppError('not_found', 404);
  const address = await databaseAddress(
    deps,
    link.account_id,
    link.project_id,
    `database_${link.stage}`,
  );
  if (!address) throw new AppError('not_found', 404);
  return {
    name: copyName(link.slug, link.stage, new Date()),
    body: deps.copies.open(address),
  };
}

/** Pono forgets the project; everything at the person's own accounts stays as it is. */
export async function leaveProject(
  deps: HandoverDeps,
  person: Person,
  slug: string,
  confirm: unknown,
): Promise<{ facts: HandoverResponse }> {
  const { project, facts } = await read(deps, person, slug);
  if (typeof confirm !== 'string' || !namesProject(confirm, project))
    throw new AppError('confirmation_mismatch', 400);
  if (project.state !== 'ready') throw new AppError('project_not_ready', 409);
  if (facts.databases.some((d) => d.owner === 'pono')) throw new AppError('databases_at_pono', 409);
  await releasesSettled(deps.db, project.id);
  await deps.beforeLeave?.({
    accountId: person.id,
    projectId: project.id,
    repository: facts.repository?.name ?? null,
  });
  await forgetProject(deps.db, person, project, 'project.left', {
    repository: facts.repository?.name ?? null,
  });
  return { facts };
}
