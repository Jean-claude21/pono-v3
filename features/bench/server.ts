import { Hono } from 'hono';
import type { AdminBenchResponse } from '@pono/contracts';
import { requireSession, type AccountEnv } from '@pono/accounts';
import { AppError, type Database } from '@pono/platform';
import { benchCapture, benchView, startBench, type BenchDeps } from './application.ts';

/** The quality bench (spec 024): the administrator's view, a pass started, a capture kept. */
export function benchRoutes({ db, deps }: { db: Database; deps: BenchDeps }): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use('/v1/admin/bench', requireSession(db, { terms: true }));
  app.use('/v1/admin/bench/*', requireSession(db, { terms: true }));
  const admin = (role: string) => {
    if (role !== 'admin') throw new AppError('forbidden', 403);
  };
  app.get('/v1/admin/bench', async (c) => {
    const account = c.get('account');
    admin(account.role);
    const view = await benchView(deps, account);
    return c.json<AdminBenchResponse>({
      ...view,
      runs: view.runs.map((run) => ({
        ...run,
        createdAt: run.createdAt.toISOString(),
        endedAt: run.endedAt?.toISOString() ?? null,
      })),
    });
  });
  app.post('/v1/admin/bench', async (c) => {
    const account = c.get('account');
    admin(account.role);
    return c.json(await startBench(deps, account), 202);
  });
  app.get('/v1/admin/bench/captures/:entry/:position', async (c) => {
    const account = c.get('account');
    admin(account.role);
    const position = Number(c.req.param('position'));
    if (!Number.isInteger(position) || position < 0) throw new AppError('not_found', 404);
    const shot = await benchCapture(deps, account, c.req.param('entry'), position);
    return c.body(new Uint8Array(shot.data), 200, {
      'content-type': shot.mime,
      'cache-control': 'private, max-age=3600',
    });
  });
  return app;
}
