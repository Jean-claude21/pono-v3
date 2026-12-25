import { createHash, randomBytes } from 'node:crypto';
import { AppError, withAccount, type SignedIn } from '@pono/platform';
import {
  accessOf,
  hostOf,
  keepTool,
  refuse,
  toolRow,
  type Person,
  type ToolRow,
  type ToolsDeps,
} from './application.ts';
import { checkAddress, NewTool, sealContext } from './domain.ts';
import type { ToolAccess } from './ports.ts';

type Deps = Pick<ToolsDeps, 'db' | 'vault' | 'hosts'>;

/** Renewed this long before its end: a call must not leave with a token about to die. */
const EARLY_MS = 60_000;
const stateHash = (state: string) => createHash('sha256').update(state).digest('hex');
const stateContext = (accountId: string, hash: string) => `tool-sign-in:${accountId}:${hash}`;

/** Where the server sends the person back. */
export const SIGNED_IN_PATH = '/v1/tools/signed-in';

/** Begins a sign-in at a server, or again at one already linked (`tool`): the page to go to. */
export async function beginSignIn(
  deps: Deps,
  person: Person,
  input: unknown,
  publicUrl: string,
): Promise<{ url: string; site: string }> {
  const again = (input as { tool?: unknown } | null)?.tool;
  const row = typeof again === 'string' ? await toolRow(deps.db, person, again) : null;
  const parsed = NewTool.safeParse(row ? { kind: row.kind, address: row.address } : input);
  if (!parsed.success) throw new AppError('tool_invalid', 422);
  const { kind, label } = parsed.data;
  const signIn = hostOf(deps, kind).server?.signIn;
  if (!signIn) throw new AppError('tool_invalid', 422);
  const address = checkAddress(parsed.data.address, true);
  if (!address) throw new AppError('tool_address_refused', 422);
  const state = randomBytes(32).toString('base64url');
  const hash = stateHash(state);
  const { url, asked } = await signIn
    .begin({ address, state, redirect: new URL(SIGNED_IN_PATH, publicUrl).href })
    .catch(refuse);
  await withAccount(deps.db, person.id, async (c) => {
    await c.query('delete from tool_sign_ins where account_id = $1 and expires_at < now()', [
      person.id,
    ]);
    await c.query(
      `insert into tool_sign_ins (state_hash, account_id, kind, address, label, tool_id, sealed)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        hash,
        person.id,
        kind,
        address,
        label,
        row?.id ?? null,
        deps.vault.seal(JSON.stringify(asked), stateContext(person.id, hash)),
      ],
    );
  });
  return { url, site: new URL(url).hostname };
}

/** The person is back: once, in the session that began it, whatever the answer. */
export async function endSignIn(
  deps: Deps,
  person: Person,
  back: Record<string, string | undefined>,
): Promise<void> {
  const hash = stateHash(back.state ?? '');
  const begun = await withAccount(deps.db, person.id, async (c) => {
    const taken = await c.query<{
      kind: string;
      address: string;
      label: string;
      tool_id: string | null;
      sealed: string;
      live: boolean;
    }>(
      `delete from tool_sign_ins where state_hash = $1 and account_id = $2
       returning kind, address, label, tool_id, sealed, expires_at > now() as live`,
      [hash, person.id],
    );
    return taken.rows[0];
  });
  if (!begun?.live || !back.code) throw new AppError('tool_sign_in_refused', 422);
  const host = hostOf(deps, begun.kind);
  const signIn = host.server?.signIn;
  if (!signIn) throw new AppError('tool_invalid', 422);
  const asked: unknown = JSON.parse(deps.vault.open(begun.sealed, stateContext(person.id, hash)));
  const signed = await signIn
    .finish({ asked, code: back.code, iss: back.iss ?? null })
    .catch(refuse);
  const probe = await host.probe({ key: signed.access, address: begun.address }).catch(refuse);
  await keepTool(deps, person, {
    host,
    label: begun.label,
    address: begun.address,
    key: JSON.stringify(signed),
    signedIn: new URL(signed.door.issuer).hostname,
    probe,
    again: begun.tool_id,
  });
}

const signedOf = (
  deps: Pick<ToolsDeps, 'vault'>,
  row: Pick<ToolRow, 'id' | 'account_id' | 'sealed'>,
) => JSON.parse(deps.vault.open(row.sealed, sealContext(row.account_id, row.id))) as SignedIn;

/**
 * What opens a server now: the key, or a token renewed when it is about to end. `refused`: the token
 * the server just refused. One renewal at a time: a second would end the first one's.
 */
export async function freshAccess(
  deps: Deps,
  row: ToolRow,
  refused: string | null = null,
): Promise<ToolAccess> {
  const signIn = hostOf(deps, row.kind).server?.signIn;
  if (!row.signed_in || !signIn) return accessOf(deps, row);
  const stale = (signed: SignedIn) =>
    signed.access === refused || (signed.endsAt !== null && signed.endsAt < Date.now() + EARLY_MS);
  if (!stale(signedOf(deps, row))) return accessOf(deps, row);
  const done = await withAccount(deps.db, row.account_id, async (c) => {
    const found = await c.query<Pick<ToolRow, 'sealed' | 'signed_in'>>(
      'select sealed, signed_in from tool_accounts where id = $1 for update',
      [row.id],
    );
    const now = found.rows[0];
    if (!now) throw new AppError('not_found', 404);
    const kept = { ...row, ...now };
    if (!now.signed_in || !stale(signedOf(deps, kept))) return { access: accessOf(deps, kept) };
    try {
      const next = await signIn.renew(signedOf(deps, kept));
      await c.query('update tool_accounts set sealed = $2, problem = null where id = $1', [
        row.id,
        deps.vault.seal(JSON.stringify(next), sealContext(row.account_id, row.id)),
      ]);
      return { access: { key: next.access, address: row.address } };
    } catch (error) {
      // Kept with the account: the console says « sign in again », and the transaction must not undo it.
      if ((error as { code?: unknown }).code === 'tool_sign_in_ended')
        await c.query("update tool_accounts set problem = 'tool_sign_in_ended' where id = $1", [
          row.id,
        ]);
      return { error };
    }
  });
  if ('error' in done) throw done.error;
  return done.access;
}

/** Once the account is removed: the server forgets the access too, when it can. */
export async function leaveServer(deps: Deps, row: ToolRow): Promise<void> {
  if (row.signed_in)
    await hostOf(deps, row.kind)
      .server?.signIn?.end(signedOf(deps, row))
      .catch(() => undefined);
}
