import { Hono } from 'hono';
import type { ProjectToolsResponse, ToolsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import {
  checkTool,
  chooseTool,
  connectTool,
  leaveTool,
  listTools,
  projectTools,
  removeTool,
  replaceKey,
  type ToolsDeps,
} from './application.ts';
import { setAgentReads } from './agent.ts';
import { Category } from './domain.ts';

export interface ToolsRoutesOptions {
  deps: ToolsDeps;
  publicUrl: string;
}

/** The console's tools (spec 038d). A key comes in a body only; no route ever gives one back. */
export function toolsRoutes({ deps, publicUrl }: ToolsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  for (const path of [
    '/v1/tools',
    '/v1/tools/*',
    '/v1/projects/:slug/tools',
    '/v1/projects/:slug/tools/*',
  ])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));

  const body = async (c: { req: { json(): Promise<unknown> } }) =>
    (await c.req.json().catch(() => null)) ?? {};
  const category = (raw: string) => {
    const parsed = Category.safeParse(raw);
    if (!parsed.success) throw new AppError('not_found', 404);
    return parsed.data;
  };

  app.get('/v1/tools', async (c) => c.json<ToolsResponse>(await listTools(deps, c.get('account'))));
  app.post('/v1/tools', async (c) =>
    c.json(await connectTool(deps, c.get('account'), await body(c)), 201),
  );
  app.post('/v1/tools/:id/check', async (c) => {
    await checkTool(deps, c.get('account'), c.req.param('id'));
    return c.body(null, 204);
  });
  app.put('/v1/tools/:id/key', async (c) => {
    const { key } = (await body(c)) as { key?: unknown };
    await replaceKey(deps, c.get('account'), c.req.param('id'), key);
    return c.body(null, 204);
  });
  app.delete('/v1/tools/:id', async (c) => {
    await removeTool(deps, c.get('account'), c.req.param('id'));
    return c.body(null, 204);
  });

  app.get('/v1/projects/:slug/tools', async (c) =>
    c.json<ProjectToolsResponse>(await projectTools(deps, c.get('account'), c.req.param('slug'))),
  );
  app.put('/v1/projects/:slug/tools/:category', async (c) => {
    await chooseTool(
      deps,
      c.get('account'),
      c.req.param('slug'),
      category(c.req.param('category')),
      await body(c),
    );
    return c.body(null, 204);
  });
  app.put('/v1/projects/:slug/tools/:category/agent', async (c) => {
    const { on } = (await body(c)) as { on?: unknown };
    await setAgentReads(
      deps,
      c.get('account'),
      c.req.param('slug'),
      category(c.req.param('category')),
      on,
    );
    return c.body(null, 204);
  });
  app.delete('/v1/projects/:slug/tools/:category', async (c) => {
    await leaveTool(deps, c.get('account'), c.req.param('slug'), category(c.req.param('category')));
    return c.body(null, 204);
  });
  return app;
}
