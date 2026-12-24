import { Hono } from 'hono';
import { z } from 'zod';
import type { BoardResponse, SummaryResponse, WaitingResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import { findProject } from '@pono/projects';
import { boardOf } from './board.ts';
import { readSummary, setSummary } from './summary.ts';
import { mailSetting, setMail, waitingFor, type InboxDeps } from './application.ts';

const moment = async (deps: InboxDeps, accountId: string): Promise<SummaryResponse> => {
  const { settings, nextAt } = await readSummary(deps, accountId);
  return { settings, nextAt };
};

/** « À décider »: the list, and the switch for its e-mails (spec 027). */
export function inboxRoutes({ deps }: { deps: InboxDeps }): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use('/v1/me/waiting', sameOrigin(deps.publicUrl), requireSession(deps.db, { terms: true }));
  app.use('/v1/me/board', sameOrigin(deps.publicUrl), requireSession(deps.db, { terms: true }));
  app.use('/v1/me/waiting/*', sameOrigin(deps.publicUrl), requireSession(deps.db, { terms: true }));
  app.get('/v1/me/waiting', async (c) => {
    const account = c.get('account');
    const items = await waitingFor(deps, account.id);
    return c.json<WaitingResponse>({
      items: items.map(({ key: _key, since, resumesAt, ...item }) => ({
        ...item,
        since: since.toISOString(),
        resumesAt: resumesAt?.toISOString() ?? null,
      })),
      mail: await mailSetting(deps, account.id),
      summary: await moment(deps, account.id),
    });
  });
  // The board (spec 053): all the person's projects, or one of theirs.
  app.get('/v1/me/board', async (c) => {
    const { id } = c.get('account');
    const slug = c.req.query('project') ?? null;
    if (slug !== null) await findProject(deps.db, id, slug);
    return c.json<BoardResponse>(await boardOf(deps, id, slug));
  });
  // The moment of the summary (spec 036); null stops it.
  app.put('/v1/me/waiting/summary', async (c) => {
    const input: unknown = await c.req.json().catch(() => undefined);
    return c.json<SummaryResponse>(await setSummary(deps, c.get('account').id, input));
  });
  app.put('/v1/me/waiting/mail', async (c) => {
    const parsed = z
      .object({ enabled: z.boolean() })
      .safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) throw new AppError('invalid_body', 400);
    await setMail(deps, c.get('account').id, parsed.data.enabled);
    return c.json({ mail: await mailSetting(deps, c.get('account').id) });
  });
  return app;
}
