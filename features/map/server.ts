import { Hono } from 'hono';
import type { MapResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { readMap, type MapDeps } from './application.ts';

export function mapRoutes(deps: MapDeps): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const at = '/v1/projects/:slug/map';
  app.use(at, sameOrigin(deps.publicUrl), requireSession(deps.db, { terms: true }));
  app.get(at, async (c) =>
    c.json<MapResponse>(await readMap(deps, c.get('account'), c.req.param('slug'))),
  );
  return app;
}
