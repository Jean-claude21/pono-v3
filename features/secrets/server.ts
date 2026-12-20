import { Hono } from 'hono';
import type { AppSecret, SecretsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import {
  dismissRequest,
  listSecrets,
  removeSecret,
  setSecret,
  type SecretsDeps,
} from './application.ts';
import { SECRET_VALUE_MAX } from './domain.ts';

export interface SecretsRoutesOptions {
  deps: SecretsDeps;
  publicUrl: string;
}

/** The console's secrets of a project (spec 021): given, replaced, removed; never read back. */
export function secretsRoutes({ deps, publicUrl }: SecretsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  for (const path of ['/v1/projects/:slug/secrets', '/v1/projects/:slug/secrets/*'])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));

  app.get('/v1/projects/:slug/secrets', async (c) =>
    c.json<SecretsResponse>(await listSecrets(deps, c.get('account'), c.req.param('slug'))),
  );

  // The value comes in the body only, and nothing of the body is ever logged.
  app.put('/v1/projects/:slug/secrets/:name', async (c) => {
    const length = Number(c.req.header('content-length') ?? 0);
    if (length > SECRET_VALUE_MAX * 7 + 1024) throw new AppError('secret_value_too_long', 413);
    const body = (await c.req.json().catch(() => ({}))) as {
      value?: unknown;
      scope?: unknown;
      host?: unknown;
    };
    return c.json<AppSecret>(
      await setSecret(deps, c.get('account'), c.req.param('slug'), {
        name: c.req.param('name'),
        scope: body.scope,
        value: body.value,
        host: body.host,
      }),
    );
  });

  app.delete('/v1/projects/:slug/secrets/:name', async (c) => {
    await removeSecret(deps, c.get('account'), c.req.param('slug'), {
      name: c.req.param('name'),
      scope: c.req.query('scope'),
    });
    return c.body(null, 204);
  });

  app.delete('/v1/projects/:slug/secrets/requests/:id', async (c) => {
    await dismissRequest(deps, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });

  return app;
}
