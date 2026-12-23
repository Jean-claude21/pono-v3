import { Hono } from 'hono';
import type { SignalsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import { askSetup, faultReceived, ignoreSignal, readSignals, repairSignal } from './application.ts';
import { MAX_BODY } from './domain.ts';
import type { SignalsDeps } from './ports.ts';

export interface SignalsRoutesOptions {
  deps: SignalsDeps;
  publicUrl: string;
}

/** The console's « since it went online » (spec 028). */
export function signalsRoutes({ deps, publicUrl }: SignalsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const base = '/v1/projects/:slug/signals';
  for (const path of [base, `${base}/*`])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));
  const lang = async (c: { req: { json(): Promise<unknown> } }) => {
    const body = (await c.req.json().catch(() => null)) as { locale?: unknown } | null;
    return body?.locale === 'en' ? 'en' : 'fr';
  };

  app.get(base, async (c) =>
    c.json<SignalsResponse>(await readSignals(deps, c.get('account'), c.req.param('slug'))),
  );
  app.post(`${base}/setup`, async (c) =>
    c.json(
      await askSetup(deps, c.get('account'), c.req.param('slug'), await lang(c), 'console'),
      201,
    ),
  );
  app.post(`${base}/:id/repair`, async (c) => {
    const { slug, id } = c.req.param();
    return c.json(
      await repairSignal(deps, c.get('account'), slug, id, await lang(c), 'console'),
      201,
    );
  });
  app.post(`${base}/:id/ignore`, async (c) => {
    const { slug, id } = c.req.param();
    await ignoreSignal(deps, c.get('account'), slug, id);
    return c.body(null, 204);
  });
  return app;
}

/** Where the live applications tell their errors; no session, the site's own pass instead (C9). */
export function signalNoticeRoutes({ deps }: { deps: SignalsDeps }): Hono {
  const app = new Hono();
  app.post('/webhooks/signals/:project', async (c) => {
    const pass = /^Bearer (\S+)$/.exec(c.req.header('authorization') ?? '')?.[1];
    if (!pass) throw new AppError('invalid_signature', 401);
    if (Number(c.req.header('content-length') ?? 0) > MAX_BODY)
      throw new AppError('signal_too_large', 413);
    const text = await c.req.text();
    if (text.length > MAX_BODY) throw new AppError('signal_too_large', 413);
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      // Refused below, once the pass is known to be right.
    }
    const answer = await faultReceived(deps, c.req.param('project'), pass, body);
    if (answer === 'refused') throw new AppError('invalid_signature', 401);
    if (answer === 'slow') throw new AppError('signal_too_many', 429);
    if (answer === 'invalid') throw new AppError('invalid_signal', 400);
    return c.body(null, 204);
  });
  return app;
}
