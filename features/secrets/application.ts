import type { AppSecret, SecretRequest, SecretsResponse } from '@pono/contracts';
import { AppError, recordJournal, withAccount, type Database, type Vault } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  checkHost,
  checkName,
  checkValue,
  REASON_MAX,
  sealContext,
  SECRET_LIMIT,
  SecretScope,
} from './domain.ts';

export interface SecretsDeps {
  db: Database;
  vault: Vault;
  /** Told after a secret was given, replaced or removed: the sandbox's file is written again. */
  onChanged?: (project: { accountId: string; projectId: string }) => Promise<void>;
  /** An agent asked a secret (spec 027): the inbox may send one e-mail. */
  onAsked?: (event: { accountId: string; secretRequestId: string }) => Promise<unknown>;
}

interface Person {
  id: string;
  login: string;
}

const iso = (d: Date) => d.toISOString();

function scopeOf(raw: unknown): SecretScope {
  const parsed = SecretScope.safeParse(raw ?? 'development');
  if (!parsed.success) throw new AppError('secret_scope_invalid', 422);
  return parsed.data;
}

function nameOf(raw: unknown): string {
  const checked = checkName(typeof raw === 'string' ? raw : '');
  if (!checked.ok) throw new AppError(checked.code, 422);
  return checked.name;
}

function hostOf(raw: unknown): string | null {
  const checked = checkHost(typeof raw === 'string' ? raw : '');
  if (!checked.ok) throw new AppError('secret_host_invalid', 422);
  return checked.host;
}

function changed(deps: SecretsDeps, accountId: string, projectId: string) {
  void deps.onChanged?.({ accountId, projectId }).catch(() => undefined);
}

/** Names, scopes, dates and open requests of a project (C1): never a value. */
export async function listSecrets(
  deps: SecretsDeps,
  person: Person,
  slug: string,
): Promise<SecretsResponse> {
  const project = await findProject(deps.db, person.id, slug);
  return withAccount(deps.db, person.id, async (c) => {
    const secrets = await c.query<{
      name: string;
      scope: SecretScope;
      host: string | null;
      updated_at: Date;
    }>(
      'select name, scope, host, updated_at from app_secrets where project_id = $1 order by name, scope',
      [project.id],
    );
    const requests = await c.query<{
      id: string;
      name: string;
      scope: SecretScope;
      reason: string;
      host: string | null;
      source: 'agent' | 'assistant';
      created_at: Date;
    }>(
      `select id, name, scope, reason, host, source, created_at from secret_requests
       where project_id = $1 and closed_at is null order by created_at, id`,
      [project.id],
    );
    return {
      secrets: secrets.rows.map((r): AppSecret => ({
        name: r.name,
        scope: r.scope,
        host: r.host,
        updatedAt: iso(r.updated_at),
      })),
      requests: requests.rows.map((r): SecretRequest => ({
        id: r.id,
        name: r.name,
        scope: r.scope,
        reason: r.reason,
        host: r.host,
        source: r.source,
        createdAt: iso(r.created_at),
      })),
      limit: SECRET_LIMIT,
    };
  });
}

/** Gives or replaces a secret (C1, C2): sealed, its open request closed; the journal names it only. */
export async function setSecret(
  deps: SecretsDeps,
  person: Person,
  slug: string,
  input: { name: unknown; scope?: unknown; value: unknown; host?: unknown },
): Promise<AppSecret> {
  const name = nameOf(input.name);
  const scope = scopeOf(input.scope);
  const host = hostOf(input.host);
  const value = typeof input.value === 'string' ? input.value : '';
  const checked = checkValue(value);
  if (!checked.ok) throw new AppError(checked.code, 422);
  const project = await findProject(deps.db, person.id, slug);
  const sealed = deps.vault.seal(value, sealContext(project.id, name, scope));
  const saved = await withAccount(deps.db, person.id, async (c) => {
    const count = await c.query<{ n: number }>(
      `select count(*)::int as n from app_secrets
       where project_id = $1 and not (name = $2 and scope = $3)`,
      [project.id, name, scope],
    );
    if (count.rows[0]!.n >= SECRET_LIMIT) throw new AppError('secrets_full', 409);
    const row = await c.query<{ updated_at: Date; replaced: boolean }>(
      `insert into app_secrets (project_id, account_id, name, scope, sealed, host)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (project_id, name, scope)
       do update set sealed = excluded.sealed, host = excluded.host, updated_at = now()
       returning updated_at, (xmax <> 0) as replaced`,
      [project.id, person.id, name, scope, sealed, host],
    );
    await c.query(
      `update secret_requests set closed_at = now()
       where project_id = $1 and name = $2 and scope = $3 and closed_at is null`,
      [project.id, name, scope],
    );
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: row.rows[0]!.replaced ? 'secret.replaced' : 'secret.given',
      subject: project.slug,
      data: { name, scope, ...(host ? { host } : {}) },
    });
    return row.rows[0]!;
  });
  changed(deps, person.id, project.id);
  return { name, scope, host, updatedAt: iso(saved.updated_at) };
}

/** Removes a secret (C3). */
export async function removeSecret(
  deps: SecretsDeps,
  person: Person,
  slug: string,
  input: { name: unknown; scope?: unknown },
): Promise<void> {
  const name = nameOf(input.name);
  const scope = scopeOf(input.scope);
  const project = await findProject(deps.db, person.id, slug);
  await withAccount(deps.db, person.id, async (c) => {
    const removed = await c.query(
      'delete from app_secrets where project_id = $1 and name = $2 and scope = $3',
      [project.id, name, scope],
    );
    if (!removed.rowCount) throw new AppError('not_found', 404);
    await recordJournal(c, {
      accountId: person.id,
      actor: person.login,
      kind: 'secret.removed',
      subject: project.slug,
      data: { name, scope },
    });
  });
  changed(deps, person.id, project.id);
}

/** Closes a request without giving the secret. */
export async function dismissRequest(
  deps: SecretsDeps,
  person: Person,
  slug: string,
  id: string,
): Promise<void> {
  const project = await findProject(deps.db, person.id, slug);
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new AppError('not_found', 404);
  const closed = await withAccount(deps.db, person.id, (c) =>
    c.query(
      `update secret_requests set closed_at = now()
       where id = $1 and project_id = $2 and closed_at is null`,
      [id, project.id],
    ),
  );
  if (!closed.rowCount) throw new AppError('not_found', 404);
}

export type Asked = {
  state: 'asked' | 'already_asked' | 'given';
  name: string;
  scope: SecretScope;
};

/**
 * Asks the person for a secret (C6, C7): by the agent of a project, or by the assistant. A secret
 * already given is said so; the same open request is not asked twice.
 */
export async function requestSecret(
  deps: SecretsDeps,
  project: { accountId: string; projectId: string; slug: string },
  input: {
    name: unknown;
    scope?: unknown;
    reason?: unknown;
    host?: unknown;
    source: 'agent' | 'assistant';
  },
): Promise<Asked> {
  const name = nameOf(input.name);
  const scope = scopeOf(input.scope);
  const host = hostOf(input.host);
  const reason = (typeof input.reason === 'string' ? input.reason : '').trim().slice(0, REASON_MAX);
  const asked: Asked & { id?: string } = await withAccount(
    deps.db,
    project.accountId,
    async (c) => {
      const given = await c.query(
        'select 1 from app_secrets where project_id = $1 and name = $2 and scope = $3',
        [project.projectId, name, scope],
      );
      if (given.rowCount) return { state: 'given' as const, name, scope };
      const inserted = await c.query<{ id: string }>(
        `insert into secret_requests (project_id, account_id, name, scope, reason, host, source)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (project_id, name, scope) where closed_at is null do nothing
       returning id`,
        [project.projectId, project.accountId, name, scope, reason, host, input.source],
      );
      if (!inserted.rowCount) return { state: 'already_asked' as const, name, scope };
      await recordJournal(c, {
        accountId: project.accountId,
        actor: input.source === 'agent' ? 'agent' : 'assistant',
        kind: 'secret.requested',
        subject: project.slug,
        data: { name, scope },
      });
      return { state: 'asked' as const, name, scope, id: inserted.rows[0]!.id };
    },
  );
  // Asked by the agent, the person may be away: one e-mail (spec 027). Asked in the chat, she knows.
  if (asked.state === 'asked' && input.source === 'agent' && asked.id) {
    await deps
      .onAsked?.({ accountId: project.accountId, secretRequestId: asked.id })
      .catch(() => undefined);
  }
  return asked.state === 'asked'
    ? { state: asked.state, name: asked.name, scope: asked.scope }
    : asked;
}

/** The assistant's door to `requestSecret`, by slug. */
export async function requestSecretFor(
  deps: SecretsDeps,
  person: Person,
  slug: string,
  input: { name: unknown; scope?: unknown; reason?: unknown; host?: unknown },
): Promise<Asked> {
  const project = await findProject(deps.db, person.id, slug);
  return requestSecret(
    deps,
    { accountId: person.id, projectId: project.id, slug: project.slug },
    { ...input, source: 'assistant' },
  );
}

async function opened(
  deps: SecretsDeps,
  accountId: string,
  projectId: string,
  scopes: readonly SecretScope[],
): Promise<{ name: string; scope: SecretScope; host: string | null; value: string }[]> {
  const rows = await withAccount(deps.db, accountId, (c) =>
    c.query<{ name: string; scope: SecretScope; host: string | null; sealed: string }>(
      'select name, scope, host, sealed from app_secrets where project_id = $1 and scope = any($2::text[])',
      [projectId, scopes],
    ),
  );
  return rows.rows.flatMap((r) => {
    try {
      return [
        {
          name: r.name,
          scope: r.scope,
          host: r.host,
          value: deps.vault.open(r.sealed, sealContext(projectId, r.name, r.scope)),
        },
      ];
    } catch {
      return [];
    }
  });
}

/**
 * The development secrets and the services they call, for the sandbox only (C4): production
 * never goes there (P4.4).
 */
export async function developmentSecrets(
  deps: SecretsDeps,
  accountId: string,
  projectId: string,
): Promise<{ variables: Record<string, string>; hosts: string[] }> {
  const rows = await opened(deps, accountId, projectId, ['development']);
  return {
    variables: Object.fromEntries(rows.map((r) => [r.name, r.value])),
    hosts: [...new Set(rows.flatMap((r) => (r.host ? [r.host] : [])))],
  };
}

/** The application's variables of one scope, for its releases (specs 025, 026). */
export async function releaseSecrets(
  deps: SecretsDeps,
  accountId: string,
  projectId: string,
  scope: SecretScope,
): Promise<Record<string, string>> {
  const rows = await opened(deps, accountId, projectId, [scope]);
  return Object.fromEntries(rows.map((r) => [r.name, r.value]));
}

/** The names of one scope given or changed after a date; never a value. */
export async function secretsChangedSince(
  deps: Pick<SecretsDeps, 'db'>,
  accountId: string,
  projectId: string,
  scope: SecretScope,
  since: Date,
): Promise<string[]> {
  const found = await withAccount(deps.db, accountId, (c) =>
    c.query<{ name: string }>(
      'select name from app_secrets where project_id = $1 and scope = $2 and updated_at > $3 order by name',
      [projectId, scope, since],
    ),
  );
  return found.rows.map((r) => r.name);
}

/** Every value of the project, both scopes: what a push must never contain (C8). */
export async function secretValues(
  deps: SecretsDeps,
  accountId: string,
  projectId: string,
): Promise<string[]> {
  return (await opened(deps, accountId, projectId, ['development', 'production'])).map(
    (r) => r.value,
  );
}
