import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type {
  PreviewResponse,
  SandboxResponse,
  WorkDetailResponse,
  WorkItemResponse,
  WorkListResponse,
  WorkResponse,
} from '@pono/contracts';
import { agentStatuses, recordQuota } from '@pono/keys';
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
import { IDLE_MINUTES, isModelPath, LIVE_STATES, networkAllowList } from './domain.ts';
import {
  cancelWork,
  followWork,
  listWorks,
  refuseWorks,
  startWork,
  workItems,
  workOf,
  type Work,
  type WorkItem,
} from './works.ts';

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
  app.use('/v1/projects/:slug/works', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/works/*', sameOrigin(publicUrl), requireSession(db, { terms: true }));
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

  app.post('/v1/projects/:slug/works', async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    const work = await startWork(ready(), c.get('account'), c.req.param('slug'), input);
    return c.json<WorkResponse>(workView(work), 202);
  });
  app.get('/v1/projects/:slug/works', async (c) => {
    const person = c.get('account');
    const works = await listWorks({ db }, person, c.req.param('slug'));
    const run = new Set((deps?.runtimes ?? []).map((r) => r.agent));
    const agents = (await agentStatuses(db, person.id))
      .filter((s) => s.connectedAt !== null && run.has(s.agent))
      .map((s) => s.agent);
    return c.json<WorkListResponse>({ works: works.map(workView), agents });
  });
  app.get('/v1/works/:id', async (c) => {
    const person = c.get('account');
    const work = await workOf({ db }, person, c.req.param('id'));
    const items = await workItems({ db }, person, work.id);
    return c.json<WorkDetailResponse>({ work: workView(work), items: items.map(itemView) });
  });
  app.post('/v1/works/:id/cancel', async (c) =>
    c.json<WorkResponse>(workView(await cancelWork(ready(), c.get('account'), c.req.param('id')))),
  );
  // Live feed: the lines kept so far once, then each new line and each change of state.
  app.get('/v1/works/:id/stream', async (c) => {
    const person = c.get('account');
    const work = await workOf({ db }, person, c.req.param('id'));
    return streamSSE(c, async (stream) => {
      const queue: { event: string; data: string }[] = [];
      let wake: (() => void) | null = null;
      const push = (event: string, data: unknown) => {
        queue.push({ event, data: JSON.stringify(data) });
        wake?.();
      };
      const stop = followWork(work.id, (event) => {
        if (event.item) push('item', itemView(event.item));
        if (event.work) push('work', workView(event.work));
      });
      let last = 0;
      for (const item of await workItems({ db }, person, work.id)) {
        last = item.seq;
        await stream.writeSSE({ event: 'item', data: JSON.stringify(itemView(item)) });
      }
      const now = await workOf({ db }, person, work.id);
      await stream.writeSSE({ event: 'work', data: JSON.stringify(workView(now)) });
      let open = LIVE_STATES.includes(now.state);
      stream.onAbort(() => {
        open = false;
        wake?.();
      });
      while (open) {
        if (!queue.length) {
          await new Promise<void>((resolve) => {
            wake = resolve;
            setTimeout(resolve, 15_000);
          });
          wake = null;
        }
        if (!queue.length) {
          await stream.writeSSE({ event: 'ping', data: '{}' });
          continue;
        }
        const next = queue.shift()!;
        if (next.event === 'item' && (JSON.parse(next.data) as { seq: number }).seq <= last)
          continue;
        await stream.writeSSE(next);
        if (next.event === 'work')
          open = LIVE_STATES.includes((JSON.parse(next.data) as WorkResponse).state);
      }
      stop();
    });
  });
  return app;
}

const workView = (work: Work): WorkResponse => ({
  ...work,
  resetsAt: work.resetsAt?.toISOString() ?? null,
  createdAt: work.createdAt.toISOString(),
  endedAt: work.endedAt?.toISOString() ?? null,
});

const itemView = (item: WorkItem): WorkItemResponse => ({
  seq: item.seq,
  at: item.at.toISOString(),
  item: item.item,
});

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
    if (!deps || !path) return c.json(REFUSED, 401);
    const bearer = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const pass = bearer || (c.req.header('x-api-key') ?? '');
    const granted = await authorizePass(deps, pass);
    if (
      !granted ||
      !isModelPath(url.pathname.slice('/relay/model'.length), granted.runtime.modelPaths)
    )
      return c.json(REFUSED, 401);
    const body =
      c.req.method === 'GET' || c.req.method === 'HEAD' ? null : await c.req.arrayBuffer();
    const answer = await granted.runtime.forward({
      pathAndQuery: path + url.search,
      method: c.req.method,
      headers: c.req.raw.headers,
      body,
      connection: granted.connection,
    });
    // What the provider says of the subscription: kept for the person, and acted on for the work.
    for (const quota of granted.runtime.readQuota(answer.headers)) {
      void recordQuota(deps.db, granted.accountId, granted.agent, quota).catch(() => undefined);
    }
    const refusal = granted.runtime.refusal(answer.status, answer.headers);
    if (refusal) void refuseWorks(deps, granted, refusal).catch(() => undefined);
    return answer;
  });
  return app;
}
