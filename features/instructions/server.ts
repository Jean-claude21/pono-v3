import { Hono } from 'hono';
import type { InstructionsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import {
  instructionSeen,
  keepInstruction,
  pauseInstruction,
  readInstructions,
  removeInstruction,
  sayInstruction,
} from './application.ts';
import type { InstructionsDeps } from './ports.ts';

/** The sentences of a project (spec 073), written and changed by its owner alone. */
export function instructionsRoutes({
  deps,
  publicUrl,
}: {
  deps: InstructionsDeps;
  publicUrl: string;
}): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const base = '/v1/projects/:slug/instructions';
  for (const path of [base, `${base}/*`])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));

  app.get(base, async (c) =>
    c.json<InstructionsResponse>(
      await readInstructions(deps, c.get('account'), c.req.param('slug')),
    ),
  );
  app.post(base, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    return c.json(await sayInstruction(deps, c.get('account'), c.req.param('slug'), body), 201);
  });
  /** Other words in its place: read again, and confirmed again. */
  app.put(`${base}/:id`, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const { slug, id } = c.req.param();
    return c.json(await sayInstruction(deps, c.get('account'), slug, body, { id }));
  });
  app.post(`${base}/:id/keep`, async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const { slug, id } = c.req.param();
    return c.json(await keepInstruction(deps, c.get('account'), slug, id, body));
  });
  for (const [name, paused] of [
    ['pause', true],
    ['resume', false],
  ] as const)
    app.post(`${base}/:id/${name}`, async (c) => {
      const { slug, id } = c.req.param();
      await pauseInstruction(deps, c.get('account'), slug, id, paused);
      return c.body(null, 204);
    });
  app.post(`${base}/:id/seen`, async (c) => {
    await instructionSeen(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });
  app.delete(`${base}/:id`, async (c) => {
    await removeInstruction(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });
  return app;
}
