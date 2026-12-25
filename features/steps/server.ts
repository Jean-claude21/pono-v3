import { Hono } from 'hono';
import type { StepsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { readSteps, setSteps, type StepsDeps } from './application.ts';

/** The console's checks card (spec 050); the chat's tool calls the same use cases. */
export function stepsRoutes({
  deps,
  publicUrl,
}: {
  deps: StepsDeps;
  publicUrl: string;
}): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const path = '/v1/projects/:slug/steps';
  app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));
  app.get(path, async (c) =>
    c.json<StepsResponse>(await readSteps(deps, c.get('account'), c.req.param('slug'))),
  );
  app.put(path, async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    return c.json<StepsResponse>(
      await setSteps(deps, c.get('account'), c.req.param('slug'), input),
    );
  });
  return app;
}
