import { Hono } from 'hono';
import type { AdminMonitoringResponse, MinutesResponse } from '@pono/contracts';
import { requireSession, type AccountEnv } from '@pono/accounts';
import { AppError, type Database } from '@pono/platform';
import { minutesOf, overview, type MonitoringDeps } from './application.ts';

/** The administrator's monitoring; the person's own minutes (never an amount). */
export function monitoringRoutes({
  db,
  deps,
}: {
  db: Database;
  deps: MonitoringDeps;
}): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use('/v1/admin/monitoring', requireSession(db, { terms: true }));
  app.use('/v1/me/minutes', requireSession(db, { terms: true }));
  app.get('/v1/admin/monitoring', async (c) => {
    if (c.get('account').role !== 'admin') throw new AppError('forbidden', 403);
    const view = await overview(deps);
    return c.json<AdminMonitoringResponse>({
      ...view,
      incidents: view.incidents.map((i) => ({
        ...i,
        firstAt: i.firstAt.toISOString(),
        lastAt: i.lastAt.toISOString(),
      })),
    });
  });
  app.get('/v1/me/minutes', async (c) =>
    c.json<MinutesResponse>(await minutesOf(db, c.get('account').id)),
  );
  return app;
}
