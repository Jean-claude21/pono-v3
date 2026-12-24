import { Hono } from 'hono';
import type { LoopsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import { editLoop, loopSeen, pauseLoop, readLoops, removeLoop, writeLoop } from './application.ts';
import type { LoopsDeps } from './ports.ts';

export interface LoopsRoutesOptions {
  deps: LoopsDeps;
  publicUrl: string;
}

const MAX_OTHERS = 20;

/** The loops of a project (spec 042), written and changed by its owner alone. */
export function loopsRoutes({ deps, publicUrl }: LoopsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const base = '/v1/projects/:slug/loops';
  for (const path of [base, `${base}/*`])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));

  app.get(base, async (c) =>
    c.json<LoopsResponse>(await readLoops(deps, c.get('account'), c.req.param('slug'))),
  );
  /** The same phrase for other projects of the person (`others`): each says whether it was kept. */
  app.post(base, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const slug = c.req.param('slug');
    const kept = await writeLoop(deps, c.get('account'), slug, body, 'console');
    const asked = (body as { others?: unknown }).others;
    const others = Array.isArray(asked)
      ? [...new Set(asked.filter((o): o is string => typeof o === 'string' && o !== slug))]
      : [];
    const refused: { slug: string; code: string }[] = [];
    for (const other of others.slice(0, MAX_OTHERS))
      await writeLoop(deps, c.get('account'), other, body, 'console').catch((error: unknown) => {
        if (!(error instanceof AppError)) throw error;
        refused.push({ slug: other, code: error.code });
      });
    return c.json({ id: kept.id, refused }, 201);
  });
  app.put(`${base}/:id`, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    await editLoop(deps, c.get('account'), c.req.param('slug'), c.req.param('id'), body);
    return c.body(null, 204);
  });
  for (const [name, paused] of [
    ['pause', true],
    ['resume', false],
  ] as const)
    app.post(`${base}/:id/${name}`, async (c) => {
      await pauseLoop(deps, c.get('account'), c.req.param('slug'), c.req.param('id'), paused);
      return c.body(null, 204);
    });
  app.post(`${base}/:id/seen`, async (c) => {
    await loopSeen(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });
  app.delete(`${base}/:id`, async (c) => {
    await removeLoop(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });
  return app;
}
