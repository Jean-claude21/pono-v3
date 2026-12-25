import { Hono } from 'hono';
import type { WakeUpsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import {
  arrivalSeen,
  cardOf,
  listenTo,
  readWakeUps,
  removeBell,
  replaceAddress,
  ring,
  writeBell,
} from './application.ts';
import { MAX_BODY } from './domain.ts';
import type { BellsDeps } from './ports.ts';

/** What wakes Pono on a project (spec 049), read and changed by its owner alone. */
export function wakeUpRoutes({ deps }: { deps: BellsDeps }): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const base = '/v1/projects/:slug/wake-ups';
  for (const path of [base, `${base}/*`])
    app.use(path, sameOrigin(deps.publicUrl), requireSession(deps.db, { terms: true }));
  const body = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);

  app.get(base, async (c) =>
    c.json<WakeUpsResponse>(await readWakeUps(deps, c.get('account'), c.req.param('slug'))),
  );
  app.put(`${base}/sources`, async (c) => {
    await listenTo(deps, c.get('account'), c.req.param('slug'), await body(c));
    return c.body(null, 204);
  });
  app.post(`${base}/bells`, async (c) =>
    c.json(
      await writeBell(deps, c.get('account'), c.req.param('slug'), await body(c), 'console'),
      201,
    ),
  );
  app.put(`${base}/bells/:id`, async (c) => {
    const { slug, id } = c.req.param();
    return c.json(await writeBell(deps, c.get('account'), slug, await body(c), 'console', id));
  });
  app.post(`${base}/bells/:id/address`, async (c) => {
    const { slug, id } = c.req.param();
    return c.json(await replaceAddress(deps, c.get('account'), slug, id));
  });
  app.delete(`${base}/bells/:id`, async (c) => {
    await removeBell(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });
  app.post(`${base}/arrivals/:id/card`, async (c) => {
    const { slug, id } = c.req.param();
    return c.json(await cardOf(deps, c.get('account'), slug, id), 201);
  });
  app.post(`${base}/arrivals/:id/seen`, async (c) => {
    await arrivalSeen(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });
  return app;
}

/** Where any tool rings; no session, the address itself is the proof. */
export function bellRoutes({ deps }: { deps: BellsDeps }): Hono {
  const app = new Hono();
  app.post('/webhooks/bells/:bell/:pass', async (c) => {
    if (Number(c.req.header('content-length') ?? 0) > MAX_BODY)
      throw new AppError('bell_too_large', 413);
    const text = await c.req.text();
    if (text.length > MAX_BODY) throw new AppError('bell_too_large', 413);
    const { bell, pass } = c.req.param();
    const answer = await ring(deps, bell, pass, text, c.req.header('content-type') ?? '');
    if (answer === 'refused') throw new AppError('not_found', 404);
    if (answer === 'slow') throw new AppError('bell_too_many', 429);
    return c.body(null, 204);
  });
  return app;
}
