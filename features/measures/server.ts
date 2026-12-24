import { Hono } from 'hono';
import type { MeasuresResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { askFigure, askSetup, readMeasures } from './application.ts';
import { daysOf } from './domain.ts';
import type { MeasuresDeps } from './ports.ts';

export interface MeasuresRoutesOptions {
  deps: MeasuresDeps;
  publicUrl: string;
}

/** The console's figures (spec 041): reading them is what reads the tool. */
export function measuresRoutes({ deps, publicUrl }: MeasuresRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const base = '/v1/projects/:slug/measures';
  for (const path of [base, `${base}/*`])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));

  app.get(base, async (c) =>
    c.json<MeasuresResponse>(
      await readMeasures(deps, c.get('account'), c.req.param('slug'), daysOf(c.req.query('days'))),
    ),
  );
  app.post(`${base}/again`, async (c) => {
    await readMeasures(deps, c.get('account'), c.req.param('slug'), daysOf(null), true);
    return c.body(null, 204);
  });
  app.post(`${base}/setup`, async (c) => {
    const body = (await c.req.json().catch(() => null)) as { locale?: unknown } | null;
    const lang = body?.locale === 'en' ? 'en' : 'fr';
    return c.json(
      await askSetup(deps, c.get('account'), c.req.param('slug'), lang, 'console'),
      201,
    );
  });
  app.post(`${base}/figure`, async (c) => {
    const body = (await c.req.json().catch(() => null)) as {
      what?: unknown;
      locale?: unknown;
    } | null;
    const lang = body?.locale === 'en' ? 'en' : 'fr';
    const slug = c.req.param('slug');
    return c.json(await askFigure(deps, c.get('account'), slug, body?.what, lang, 'console'), 201);
  });
  return app;
}
