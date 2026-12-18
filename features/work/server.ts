import { Hono } from 'hono';
import type { PreviewResponse, SandboxResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError, type Database } from '@pono/platform';
import {
  authorizePass,
  openSandbox,
  pauseSandbox,
  previewSandbox,
  sandboxOf,
  stopSandbox,
  type Sandbox,
  type WorkDeps,
} from './application.ts';
import { IDLE_MINUTES, isModelPath, networkAllowList } from './domain.ts';

export interface WorkRoutesOptions {
  db: Database;
  /** Absent when the sandbox host or the vault is not configured: actions answer `sandbox_unconfigured`. */
  deps: WorkDeps | undefined;
  publicUrl: string;
}

/** Before the sandbox exists, the list it will get is shown. */
const view = (sandbox: Sandbox, deps: WorkDeps): SandboxResponse => ({
  state: sandbox.state,
  failure: sandbox.failure,
  network: sandbox.network.length ? sandbox.network : networkAllowList(deps.relayUrl),
  idleMinutes: IDLE_MINUTES,
});

/** The project sheet's sandbox card. */
export function workRoutes({ db, deps, publicUrl }: WorkRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use(
    '/v1/projects/:slug/sandbox/*',
    sameOrigin(publicUrl),
    requireSession(db, { terms: true }),
  );
  app.use('/v1/projects/:slug/sandbox', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  const ready = (): WorkDeps => {
    if (!deps) throw new AppError('sandbox_unconfigured', 503);
    return deps;
  };

  app.get('/v1/projects/:slug/sandbox', async (c) =>
    c.json<SandboxResponse>(
      view(await sandboxOf(ready(), c.get('account'), c.req.param('slug')), ready()),
    ),
  );
  app.post('/v1/projects/:slug/sandbox/open', async (c) =>
    c.json<SandboxResponse>(
      view(await openSandbox(ready(), c.get('account'), c.req.param('slug')), ready()),
    ),
  );
  app.post('/v1/projects/:slug/sandbox/pause', async (c) =>
    c.json<SandboxResponse>(
      view(await pauseSandbox(ready(), c.get('account'), c.req.param('slug')), ready()),
    ),
  );
  app.post('/v1/projects/:slug/sandbox/stop', async (c) =>
    c.json<SandboxResponse>(
      view(await stopSandbox(ready(), c.get('account'), c.req.param('slug')), ready()),
    ),
  );
  app.post('/v1/projects/:slug/sandbox/preview', async (c) => {
    const link = await previewSandbox(ready(), c.get('account'), c.req.param('slug'));
    return c.json<PreviewResponse>({ url: link.url, expiresAt: link.expiresAt.toISOString() });
  });
  return app;
}

const REFUSED = { error: { code: 'agent_disconnected' } };

/**
 * The model relay (proof E3): the agent in the sandbox holds a pass, never the person's token.
 * Only model-call paths are relayed. Nothing of a request (headers, body) is ever logged.
 */
export function relayRoutes({ deps }: { deps: WorkDeps | undefined }): Hono {
  const app = new Hono();
  app.all('/relay/model/*', async (c) => {
    const url = new URL(c.req.url);
    const path = url.pathname.slice('/relay/model'.length);
    if (!deps || !isModelPath(path)) return c.json(REFUSED, 401);
    const bearer = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const pass = bearer || (c.req.header('x-api-key') ?? '');
    const granted = await authorizePass(deps, pass);
    if (!granted) return c.json(REFUSED, 401);
    const body =
      c.req.method === 'GET' || c.req.method === 'HEAD' ? null : await c.req.arrayBuffer();
    return granted.runtime.forward({
      pathAndQuery: path + url.search,
      method: c.req.method,
      headers: c.req.raw.headers,
      body,
      token: granted.token,
    });
  });
  return app;
}
