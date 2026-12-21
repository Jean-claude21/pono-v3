import { Hono } from 'hono';
import { deleteCookie } from 'hono/cookie';
import { requireSession, sameOrigin, SESSION_COOKIE, type AccountEnv } from '@pono/accounts';
import {
  accountData,
  dataByLink,
  deleteAccount,
  pruneJournal,
  type PrivacyDeps,
} from './application.ts';
import { copyName } from './domain.ts';

const attachment = (copy: unknown, name: string) =>
  new Response(JSON.stringify(copy, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
    },
  });

/** The person's rights, done by herself (spec 031). */
export function privacyRoutes({
  deps,
  onPruned,
}: {
  deps: PrivacyDeps;
  /** Told how many journal lines went, or why the pruning failed. */
  onPruned?: (lines: number | null, error?: unknown) => void;
}): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  // The journal is pruned after a request of the API, which already woke the database; at most
  // once a day, never on a timer (Kete rule: the database must be able to sleep).
  app.use('/v1/*', async (_c, next) => {
    await next();
    pruneJournal(deps).then(
      (lines) => {
        if (lines !== null) onPruned?.(lines);
      },
      (error) => onPruned?.(null, error),
    );
  });
  app.use('/v1/me/data', sameOrigin(deps.publicUrl), requireSession(deps.db));
  app.use('/v1/me/account', sameOrigin(deps.publicUrl), requireSession(deps.db));
  // A copy of everything Pono keeps, downloaded at once.
  app.get('/v1/me/data', async (c) => {
    const account = c.get('account');
    return attachment(await accountData(deps, account.id), copyName(account.login, new Date()));
  });
  // The chat's link: no session needed, the token is the key; once, ten minutes.
  app.get('/v1/data/:token', async (c) => {
    const { login, copy } = await dataByLink(deps, c.req.param('token'));
    return attachment(copy, copyName(login, new Date()));
  });
  app.delete('/v1/me/account', async (c) => {
    const body = (await c.req.json().catch(() => null)) as {
      confirm?: unknown;
      repositories?: unknown;
    } | null;
    const done = await deleteAccount(deps, c.get('account'), body ?? {});
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json(done);
  });
  return app;
}
