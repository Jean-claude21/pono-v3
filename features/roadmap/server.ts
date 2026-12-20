import { Hono } from 'hono';
import type { CalendarResponse, RoadmapResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { calendarOf, makeCalendar, roadmapOf, type RoadmapDeps } from './application.ts';
import { asLocale } from './domain.ts';

export interface RoadmapRoutesOptions {
  deps: RoadmapDeps;
  publicUrl: string;
}

/** The console's roadmap, and the calendar address an agenda reads without a session. */
export function roadmapRoutes({ deps, publicUrl }: RoadmapRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  for (const path of ['/v1/projects/:slug/roadmap', '/v1/projects/:slug/calendar'])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));

  app.get('/v1/projects/:slug/roadmap', async (c) =>
    c.json<RoadmapResponse>(await roadmapOf(deps, c.get('account'), c.req.param('slug'))),
  );

  app.post('/v1/projects/:slug/calendar', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { locale?: unknown };
    return c.json<CalendarResponse>(
      await makeCalendar(
        deps.db,
        c.get('account'),
        c.req.param('slug'),
        asLocale(body.locale),
        publicUrl,
      ),
      201,
    );
  });

  // An agenda asks again every few hours; the plan is read when it asks, never on a timer.
  app.get('/v1/calendars/:file', async (c) => {
    const ics = await calendarOf(deps, c.req.param('file'));
    return c.body(ics, 200, {
      'content-type': 'text/calendar; charset=utf-8',
      'cache-control': 'private, max-age=3600',
    });
  });

  return app;
}
