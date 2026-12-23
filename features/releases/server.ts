import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type {
  LiveChecksResponse,
  LiveReleasesResponse,
  ProjectReleasesResponse,
} from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  askForFix,
  askToPrepare,
  followReleases,
  noticeReceived,
  projectReleases,
  publish,
  releaseImage,
  takeDown,
  type ReleasesDeps,
} from './application.ts';
import { checkDomain, connectDomain, removeDomain } from './domains.ts';
import { goBack, goLive, liveChecks, liveReleases, restoreDatabase } from './production.ts';

export interface ReleasesRoutesOptions {
  deps: ReleasesDeps;
  publicUrl: string;
}

/** Open pages are told for this long, then connect again. */
const STREAM_MS = 30 * 60_000;

/** The console's releases (spec 025). */
export function releasesRoutes({ deps, publicUrl }: ReleasesRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const base = '/v1/projects/:slug/releases';
  for (const path of [base, `${base}/*`])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));
  const lang = async (c: { req: { json(): Promise<unknown> } }) => {
    const body = (await c.req.json().catch(() => null)) as { locale?: unknown } | null;
    return body?.locale === 'en' ? 'en' : 'fr';
  };
  const slug = (c: { req: { param(name: 'slug'): string } }) => c.req.param('slug');

  app.get(base, async (c) =>
    c.json<ProjectReleasesResponse>(await projectReleases(deps, c.get('account'), slug(c))),
  );
  app.post(base, async (c) => {
    await publish(deps, c.get('account'), slug(c), 'console');
    return c.body(null, 202);
  });
  app.delete(base, async (c) => {
    await takeDown(deps, c.get('account'), slug(c));
    return c.body(null, 204);
  });
  app.post(`${base}/prepare`, async (c) =>
    c.json(await askToPrepare(deps, c.get('account'), slug(c), await lang(c), 'console'), 201),
  );
  app.post(`${base}/fix`, async (c) =>
    c.json(await askForFix(deps, c.get('account'), slug(c), await lang(c), 'console'), 201),
  );
  // What everyone sees (spec 026).
  const live = `${base}/live`;
  app.get(live, async (c) =>
    c.json<LiveReleasesResponse>(await liveReleases(deps, c.get('account'), slug(c))),
  );
  app.get(`${live}/checks`, async (c) =>
    c.json<LiveChecksResponse>(await liveChecks(deps, c.get('account'), slug(c))),
  );
  app.post(live, async (c) => {
    const body = (await c.req.json().catch(() => null)) as {
      commit?: unknown;
      accept?: unknown;
    } | null;
    await goLive(
      deps,
      c.get('account'),
      slug(c),
      {
        commit: String(body?.commit ?? ''),
        accept: Array.isArray(body?.accept) ? body.accept.map(String) : [],
      },
      'console',
    );
    return c.body(null, 202);
  });
  app.post(`${live}/back`, async (c) => {
    await goBack(deps, c.get('account'), slug(c), 'console');
    return c.body(null, 202);
  });
  app.post(`${live}/database`, async (c) => {
    const body = (await c.req.json().catch(() => null)) as { name?: unknown } | null;
    await restoreDatabase(deps, c.get('account'), slug(c), body?.name);
    return c.body(null, 204);
  });
  app.post(`${live}/fix`, async (c) =>
    c.json(
      await askForFix(deps, c.get('account'), slug(c), await lang(c), 'console', 'production'),
      201,
    ),
  );
  app.delete(live, async (c) => {
    await takeDown(deps, c.get('account'), slug(c), 'production');
    return c.body(null, 204);
  });
  // The person's own domain (spec 029).
  app.post(`${live}/domain`, async (c) => {
    const body = (await c.req.json().catch(() => null)) as { name?: unknown } | null;
    await connectDomain(deps, c.get('account'), slug(c), body?.name);
    return c.body(null, 201);
  });
  app.post(`${live}/domain/check`, async (c) => {
    await checkDomain(deps, c.get('account'), slug(c));
    return c.body(null, 204);
  });
  app.delete(`${live}/domain`, async (c) => {
    await removeDomain(deps, c.get('account'), slug(c), 'console');
    return c.body(null, 204);
  });
  app.get(`${base}/events`, async (c) => {
    const project = await findProject(deps.db, c.get('account').id, slug(c));
    return streamSSE(c, async (stream) => {
      let wake: (() => void) | undefined;
      let changed = false;
      let open = true;
      const stop = followReleases(project.id, () => {
        changed = true;
        wake?.();
      });
      stream.onAbort(() => {
        open = false;
        wake?.();
      });
      const until = Date.now() + STREAM_MS;
      while (open && Date.now() < until) {
        if (!changed) {
          let timer: NodeJS.Timeout | undefined;
          await new Promise<void>((resolve) => {
            wake = resolve;
            timer = setTimeout(resolve, 15_000);
          });
          clearTimeout(timer);
        }
        if (!open) break;
        // An empty line keeps the connection; the page reads again only when something moved.
        await stream.writeSSE(
          changed ? { event: 'moved', data: '1' } : { event: 'still', data: '1' },
        );
        changed = false;
      }
      stop();
    });
  });
  app.get(`${base}/:id/image`, async (c) => {
    const image = await releaseImage(deps, c.get('account'), slug(c), c.req.param('id'));
    c.header('content-type', image.mime);
    c.header('cache-control', 'private, max-age=31536000, immutable');
    c.header('x-content-type-options', 'nosniff');
    return c.body(new Uint8Array(image.bytes));
  });
  return app;
}

/** Where the hosts tell the end of a deployment; no session, a signature instead (C8). */
export function hostingNoticeRoutes({ deps }: { deps: ReleasesDeps }): Hono {
  const app = new Hono();
  app.post('/webhooks/hosting/:project/:stage?', async (c) => {
    const stage = c.req.param('stage') === 'production' ? 'production' : 'staging';
    if (Number(c.req.header('content-length') ?? 0) > 1_000_000)
      throw new AppError('invalid_signature', 401);
    const body = await c.req.text();
    if (!(await noticeReceived(deps, c.req.param('project'), stage, body, c.req.raw.headers)))
      throw new AppError('invalid_signature', 401);
    return c.json({ ok: true });
  });
  return app;
}
