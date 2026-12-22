import { Hono } from 'hono';
import type { AutonomyResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { readAutonomy, setAutonomy, type AutonomyDeps } from './application.ts';

/** The console's autonomy card (spec 035); the chat's tool calls the same use cases. */
export function autonomyRoutes({
  deps,
  publicUrl,
}: {
  deps: AutonomyDeps;
  publicUrl: string;
}): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const path = '/v1/projects/:slug/autonomy';
  app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));
  app.get(path, async (c) =>
    c.json<AutonomyResponse>(await readAutonomy(deps, c.get('account'), c.req.param('slug'))),
  );
  app.put(path, async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    return c.json<AutonomyResponse>(
      await setAutonomy(deps, c.get('account'), c.req.param('slug'), input),
    );
  });
  return app;
}
