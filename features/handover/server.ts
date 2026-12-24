import { Hono } from 'hono';
import type { HandoverResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { takeDatabases } from '@pono/tools';
import {
  copyLink,
  handoverSheet,
  leaveProject,
  openCopy,
  readHandover,
  type HandoverDeps,
} from './application.ts';
import { sheetName } from './domain.ts';

export interface HandoverRoutesOptions {
  deps: HandoverDeps;
}

const file = (name: string, type: string) => ({
  'content-type': `${type}; charset=utf-8`,
  'content-disposition': `attachment; filename="${name}"`,
  'cache-control': 'no-store',
});

export function handoverRoutes({ deps }: HandoverRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  const at = '/v1/projects/:slug/handover';
  for (const path of [at, `${at}/*`])
    app.use(path, sameOrigin(deps.publicUrl), requireSession(deps.db, { terms: true }));
  const body = async (c: { req: { json(): Promise<unknown> } }) =>
    ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  app.get(at, async (c) =>
    c.json<HandoverResponse>(await readHandover(deps, c.get('account'), c.req.param('slug'))),
  );
  app.post(`${at}/databases`, async (c) => {
    await takeDatabases(deps.tools, c.get('account'), c.req.param('slug'), await body(c));
    return c.body(null, 204);
  });
  app.post(`${at}/copy`, async (c) => {
    const { stage } = await body(c);
    return c.json({ url: await copyLink(deps, c.get('account'), c.req.param('slug'), stage) }, 201);
  });
  app.get(`${at}/sheet`, async (c) => {
    const slug = c.req.param('slug');
    const language = c.req.query('language') === 'en' ? 'en' : 'fr';
    const text = await handoverSheet(deps, c.get('account'), slug, language);
    return new Response(text, { headers: file(sheetName(slug, language), 'text/markdown') });
  });
  app.post(`${at}/leave`, async (c) => {
    await leaveProject(deps, c.get('account'), c.req.param('slug'), (await body(c)).confirm);
    return c.body(null, 204);
  });
  // The link of a copy: the token is the key, once, for ten minutes.
  app.get('/v1/copies/:token', async (c) => {
    // A look without opening (a chat that previews links) must not spend it.
    if (c.req.raw.method !== 'GET') return c.body(null, 405);
    const { name, body: copy } = await openCopy(deps, c.req.param('token'));
    return new Response(copy, { headers: file(name, 'application/sql') });
  });
  return app;
}
