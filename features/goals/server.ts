import { Hono } from 'hono';
import type { GoalsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { goalSeen, moveLimits, readGoals, removeGoal, stopGoal, writeGoal } from './application.ts';
import { chooseTry } from './choice.ts';
import { countForGoal } from './count.ts';
import type { GoalsDeps } from './ports.ts';

export interface GoalsRoutesOptions {
  deps: GoalsDeps;
  publicUrl: string;
}

/** The goals of a project (spec 043), written and stopped by its owner alone. */
export function goalsRoutes({ deps, publicUrl }: GoalsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const base = '/v1/projects/:slug/goals';
  for (const path of [base, `${base}/*`])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));

  app.get(base, async (c) =>
    c.json<GoalsResponse>(await readGoals(deps, c.get('account'), c.req.param('slug'))),
  );
  app.post(base, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const kept = await writeGoal(deps, c.get('account'), c.req.param('slug'), body, 'console');
    return c.json({ id: kept.id }, 201);
  });
  app.put(`${base}/:id`, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    await moveLimits(deps, c.get('account'), c.req.param('slug'), c.req.param('id'), body);
    return c.body(null, 204);
  });
  for (const [name, act] of [
    ['stop', stopGoal],
    ['seen', goalSeen],
  ] as const)
    app.post(`${base}/:id/${name}`, async (c) => {
      await act(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
      return c.body(null, 204);
    });
  app.post(`${base}/:id/choice`, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const { account } = c.var;
    return c.json(
      await chooseTry(deps, account, c.req.param('slug'), c.req.param('id'), body, 'console'),
    );
  });
  app.post(`${base}/:id/count`, async (c) => {
    const { account } = c.var;
    return c.json(
      await countForGoal(deps, account, c.req.param('slug'), c.req.param('id'), 'console'),
      201,
    );
  });
  app.delete(`${base}/:id`, async (c) => {
    await removeGoal(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });
  return app;
}
