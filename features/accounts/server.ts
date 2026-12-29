import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { randomBytes } from 'node:crypto';
import type { AdminAccountsResponse, MeResponse, ProvidersResponse } from '@pono/contracts';
import { AppError, type Database, type Logger, type Vault } from '@pono/platform';
import {
  acceptTerms,
  keepGrant,
  listAccounts,
  resolveSession,
  signIn,
  signOut,
} from './application.ts';
import { mayEnter, needsTerms, SESSION_DAYS, type Account } from './domain.ts';
import type { IdentityProvider } from './ports.ts';

export const SESSION_COOKIE = 'pono_session';
const STATE_COOKIE = 'pono_oauth_state';

export interface AccountsRoutesOptions {
  db: Database;
  providers: readonly IdentityProvider[];
  adminLogins: readonly string[];
  /** The only logins admitted, with the admins; empty or absent: everyone (spec 059). */
  signInLogins?: readonly string[];
  /** The console's public address: the provider comes back there, and POSTs must come from it. */
  publicUrl: string;
  log: Logger;
  /** Seals the provider's grant (D-015); without it, the grant is dropped. */
  vault?: Vault | undefined;
}

export type AccountEnv = { Variables: { account: Account } };
type Env = AccountEnv;

function secure(publicUrl: string): boolean {
  return publicUrl.startsWith('https://');
}

/**
 * A POST with the session cookie must come from the console itself: JSON only (a cross-site form
 * cannot send it without a preflight) and, when the browser says where it comes from, our origin.
 */
export function sameOrigin(publicUrl: string): MiddlewareHandler {
  const origin = new URL(publicUrl).origin;
  return async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const from = c.req.header('origin');
      const json = c.req.header('content-type')?.startsWith('application/json');
      if (!json || (from && from !== origin)) throw new AppError('forbidden', 403);
    }
    await next();
  };
}

/**
 * Lets a route through only with a live session; with `terms`, only once the person accepted the
 * current terms. Puts the account in the context. Other features use it for their own routes.
 */
export function requireSession(
  db: Database,
  options: { terms?: boolean } = {},
): MiddlewareHandler<Env> {
  return async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    const account = token ? await resolveSession(db, token) : null;
    if (!account) throw new AppError('unauthenticated', 401);
    if (options.terms && needsTerms(account)) throw new AppError('terms_not_accepted', 403);
    c.set('account', account);
    await next();
  };
}

export function accountsRoutes(options: AccountsRoutesOptions): Hono<Env> {
  const { db, providers, adminLogins, publicUrl, log, vault } = options;
  const app = new Hono<Env>();
  const cookieBase = {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax' as const,
    secure: secure(publicUrl),
  };

  const requireAccount = requireSession(db);

  const provider = (c: Context) => {
    const found = providers.find((p) => p.id === c.req.param('provider'));
    if (!found) throw new AppError('not_found', 404);
    return found;
  };
  const redirectUri = (p: IdentityProvider) => `${publicUrl}/auth/callback/${p.id}`;
  /** A console path to come back to, never another site; the consent screen keeps its request. */
  const consolePath = (next: string) =>
    /^\/(?!\/)[\w\-/]*$/.test(next) || /^\/connect\?r=[0-9a-f-]{36}$/.test(next) ? next : '';

  app.use('/auth/*', sameOrigin(publicUrl));
  app.use('/v1/*', sameOrigin(publicUrl));

  app.get('/auth/providers', (c) =>
    c.json<ProvidersResponse>({
      providers: providers.map((p) => p.id),
      open: !options.signInLogins?.length,
    }),
  );

  app.get('/auth/sign-in/:provider', (c) => {
    const p = provider(c);
    const state = randomBytes(16).toString('base64url');
    // Where to come back after signing in (the assistant's consent, spec 011): the console only.
    const back = consolePath(c.req.query('next') ?? '');
    setCookie(c, STATE_COOKIE, back ? `${state} ${back}` : state, { ...cookieBase, maxAge: 600 });
    return c.redirect(p.authorizeUrl(state, redirectUri(p), c.req.query('login')));
  });

  // Signing in again to renew what the provider lets Pono do (D-015): the provider that grants,
  // with the person's login suggested. The console links here without naming any provider.
  app.get('/auth/reconnect', async (c) => {
    const granting = providers.find((p) => p.refresh) ?? providers[0];
    if (!granting) return c.redirect('/sign-in');
    const token = getCookie(c, SESSION_COOKIE);
    const account = token ? await resolveSession(db, token) : null;
    const state = randomBytes(16).toString('base64url');
    // Where to come back to rides in the state cookie: a console path only, never another site.
    const back = consolePath(c.req.query('next') ?? '');
    setCookie(c, STATE_COOKIE, back ? `${state} ${back}` : state, { ...cookieBase, maxAge: 600 });
    return c.redirect(granting.authorizeUrl(state, redirectUri(granting), account?.login));
  });

  app.get('/auth/callback/:provider', async (c) => {
    const p = provider(c);
    const [expected, back] = (getCookie(c, STATE_COOKIE) ?? '').split(' ');
    deleteCookie(c, STATE_COOKIE, { path: '/' });
    const code = c.req.query('code');
    if (!expected || c.req.query('state') !== expected || !code) {
      return c.redirect('/sign-in?error=state');
    }
    let identity;
    try {
      identity = await p.exchange(code, redirectUri(p));
    } catch (error) {
      log.warn('sign-in refused by the provider', { provider: p.id, error });
      return c.redirect('/sign-in?error=provider');
    }
    if (!mayEnter(identity.login, options.signInLogins ?? [], adminLogins)) {
      return c.redirect('/sign-in?error=closed');
    }
    const { token, account } = await signIn(db, identity, { adminLogins });
    if (identity.grant && vault) await keepGrant(db, vault, account.id, p.id, identity.grant);
    setCookie(c, SESSION_COOKIE, token, { ...cookieBase, maxAge: SESSION_DAYS * 24 * 60 * 60 });
    return c.redirect(
      needsTerms(account)
        ? // An invitation brings people who never signed in: the way back outlives the terms (039).
          `/welcome${back ? `?next=${encodeURIComponent(back)}` : ''}`
        : back || '/',
    );
  });

  app.post('/auth/sign-out', async (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) await signOut(db, token);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.body(null, 204);
  });

  app.get('/v1/me', requireAccount, (c) => c.json<MeResponse>(toMe(c.get('account'))));

  app.post('/v1/me/terms', requireAccount, async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { accepted?: unknown };
    if (body.accepted !== true) throw new AppError('terms_not_accepted', 400);
    return c.json<MeResponse>(toMe(await acceptTerms(db, c.get('account'))));
  });

  app.get('/v1/admin/accounts', requireAccount, async (c) => {
    if (c.get('account').role !== 'admin') throw new AppError('forbidden', 403);
    const accounts = await listAccounts(db);
    return c.json<AdminAccountsResponse>({
      accounts: accounts.map((a) => ({
        id: a.id,
        login: a.login,
        name: a.name,
        email: a.email,
        role: a.role,
        createdAt: a.createdAt.toISOString(),
        termsAcceptedAt: a.termsAcceptedAt?.toISOString() ?? null,
      })),
    });
  });

  return app;
}

function toMe(account: Account): MeResponse {
  return {
    id: account.id,
    login: account.login,
    name: account.name,
    role: account.role,
    termsAccepted: !needsTerms(account),
  };
}
