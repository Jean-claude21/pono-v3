import { Hono } from 'hono';
import type {
  ProjectServersResponse,
  ProjectToolsResponse,
  StackResponse,
  ToolsResponse,
} from '@pono/contracts';
import { clearStack, readStack, setStack, takeStack } from './stack.ts';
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
import { answerAsk } from './asks.ts';
import { Category } from './domain.ts';
import { beginSignIn, endSignIn, SIGNED_IN_PATH } from './sign-in.ts';
import { closeServer, projectServers, setServer } from './servers.ts';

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
    '/v1/stack',
    '/v1/stack/*',
    '/v1/projects/:slug/tools',
    '/v1/projects/:slug/tools/*',
    '/v1/projects/:slug/servers',
    '/v1/projects/:slug/servers/*',
    '/v1/projects/:slug/asks/*',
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
  // A server that takes no key (048b): the person signs in there, and comes back here.
  app.post('/v1/tools/sign-in', async (c) =>
    c.json(await beginSignIn(deps, c.get('account'), await body(c), publicUrl)),
  );
  app.get(SIGNED_IN_PATH, async (c) => {
    const problem = await endSignIn(deps, c.get('account'), c.req.query()).then(
      () => null,
      (error: unknown) => (error instanceof AppError ? error.code : 'tool_unreachable'),
    );
    const back = new URL('/connections?tab=tools', publicUrl);
    back.searchParams.set('view', problem ?? 'signed-in');
    c.header('cache-control', 'no-store');
    c.header('referrer-policy', 'no-referrer');
    return c.redirect(back.href, 302);
  });
  app.post('/v1/tools/:id/check', async (c) => {
    await checkTool(deps, c.get('account'), c.req.param('id'));
    return c.body(null, 204);
  });
  app.put('/v1/tools/:id/key', async (c) => {
    await replaceKey(deps, c.get('account'), c.req.param('id'), await body(c));
    return c.body(null, 204);
  });
  app.delete('/v1/tools/:id', async (c) => {
    await removeTool(deps, c.get('account'), c.req.param('id'));
    return c.body(null, 204);
  });

  app.get('/v1/stack', async (c) => c.json<StackResponse>(await readStack(deps, c.get('account'))));
  app.put('/v1/stack/:category', async (c) => {
    await setStack(deps, c.get('account'), category(c.req.param('category')), await body(c));
    return c.body(null, 204);
  });
  app.delete('/v1/stack/:category', async (c) => {
    await clearStack(deps, c.get('account'), category(c.req.param('category')));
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
  // The stack's tool for one need, tried again (spec 046).
  app.post('/v1/projects/:slug/tools/:category/stack', async (c) => {
    await takeStack(deps, c.get('account'), c.req.param('slug'), category(c.req.param('category')));
    return c.body(null, 204);
  });
  app.delete('/v1/projects/:slug/tools/:category', async (c) => {
    await leaveTool(deps, c.get('account'), c.req.param('slug'), category(c.req.param('category')));
    return c.body(null, 204);
  });
  app.get('/v1/projects/:slug/servers', async (c) =>
    c.json<ProjectServersResponse>(
      await projectServers(deps, c.get('account'), c.req.param('slug')),
    ),
  );
  app.put('/v1/projects/:slug/servers/:tool', async (c) => {
    await setServer(
      deps,
      c.get('account'),
      c.req.param('slug'),
      c.req.param('tool'),
      await body(c),
    );
    return c.body(null, 204);
  });
  app.delete('/v1/projects/:slug/servers/:tool', async (c) => {
    await closeServer(deps, c.get('account'), c.req.param('slug'), c.req.param('tool'));
    return c.body(null, 204);
  });
  app.post('/v1/projects/:slug/asks/:id', async (c) => {
    const { yes } = (await body(c)) as { yes?: unknown };
    return c.json(
      await answerAsk(deps, c.get('account'), c.req.param('slug'), c.req.param('id'), yes),
    );
  });
  return app;
}
