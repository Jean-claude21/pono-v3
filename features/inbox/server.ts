import { Hono } from 'hono';
import { z } from 'zod';
import type { WaitingResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import { mailSetting, setMail, waitingFor, type InboxDeps } from './application.ts';

/** « À décider »: the list, and the switch for its e-mails (spec 027). */
export function inboxRoutes({ deps }: { deps: InboxDeps }): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use('/v1/me/waiting', sameOrigin(deps.publicUrl), requireSession(deps.db, { terms: true }));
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
    });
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
