import { Hono } from 'hono';
import type { DatabaseHealthResponse, HealthResponse } from '@pono/contracts';
import { toErrorBody } from '@pono/platform';

export interface AppDependencies {
  /** Present when a database is configured; `/health` never calls it. */
  pingDatabase?: () => Promise<boolean>;
}

/** The HTTP surface. Features add their routes here as they arrive. */
export function createApp(deps: AppDependencies = {}): Hono {
  const app = new Hono();

  app.get('/health', (c) => c.json<HealthResponse>({ status: 'ok' }));

  app.get('/health/db', async (c) => {
    if (!deps.pingDatabase) return c.json<DatabaseHealthResponse>({ status: 'unconfigured' }, 503);
    const ok = await deps.pingDatabase();
    return c.json<DatabaseHealthResponse>({ status: ok ? 'ok' : 'down' }, ok ? 200 : 503);
  });

  app.notFound((c) => c.json({ error: { code: 'not_found' } }, 404));
  app.onError((error, c) => {
    const { status, body } = toErrorBody(error);
    return c.json(body, status as 400);
  });

  return app;
}
