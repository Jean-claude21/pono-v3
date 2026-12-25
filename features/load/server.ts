import { Hono } from 'hono';
import type { LoadResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { readLoad, setLoad, startLoad, type LoadDeps } from './application.ts';

/** The trials of the test release (spec 051); the chat's tool calls the same use cases. */
export function loadRoutes({
  deps,
  publicUrl,
}: {
  deps: LoadDeps;
  publicUrl: string;
}): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const path = '/v1/projects/:slug/load';
  app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));
  app.get(path, async (c) =>
    c.json<LoadResponse>(
      await readLoad(deps, c.get('account'), c.req.param('slug'), c.req.query('wait') === '1'),
    ),
  );
  app.put(path, async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    return c.json<LoadResponse>(await setLoad(deps, c.get('account'), c.req.param('slug'), input));
  });
  app.post(path, async (c) =>
    c.json<LoadResponse>(await startLoad(deps, c.get('account'), c.req.param('slug')), 202),
  );
  return app;
}
