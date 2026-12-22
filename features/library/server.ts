import { Hono } from 'hono';
import type {
  ProjectSkillsResponse,
  SkillFilesResponse,
  SkillReading,
  SkillSearchResponse,
  SkillsResponse,
} from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError } from '@pono/platform';
import {
  keepSkill,
  listSkills,
  projectSkills,
  readSkill,
  removeSkill,
  searchSkills,
  skillContent,
  turnSkill,
  type LibraryDeps,
} from './application.ts';

/** A zip of 12 MB at most, in base64: pictures are left out once read. */
const BODY_MAX = 16_800_000;

export interface LibraryRoutesOptions {
  deps: LibraryDeps;
  publicUrl: string;
}

/** The console's skills (spec 038e). */
export function libraryRoutes({ deps, publicUrl }: LibraryRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  for (const path of [
    '/v1/skills',
    '/v1/skills/*',
    '/v1/projects/:slug/skills',
    '/v1/projects/:slug/skills/*',
  ])
    app.use(path, sameOrigin(publicUrl), requireSession(deps.db, { terms: true }));

  const body = async (c: {
    req: { json(): Promise<unknown>; header(name: string): string | undefined };
  }) => {
    if (Number(c.req.header('content-length') ?? 0) > BODY_MAX)
      throw new AppError('skill_too_large', 413);
    return ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  };

  app.get('/v1/skills', async (c) =>
    c.json<SkillsResponse>(await listSkills(deps, c.get('account'))),
  );
  app.get('/v1/skills/search', async (c) =>
    c.json<SkillSearchResponse>(await searchSkills(deps, c.req.query('q') ?? '')),
  );
  app.post('/v1/skills/read', async (c) =>
    c.json<SkillReading>(await readSkill(deps, await body(c))),
  );
  app.post('/v1/skills', async (c) =>
    c.json(await keepSkill(deps, c.get('account'), await body(c)), 201),
  );
  app.get('/v1/skills/:key', async (c) =>
    c.json<SkillFilesResponse>(await skillContent(deps, c.get('account'), c.req.param('key'))),
  );
  app.put('/v1/skills/:key', async (c) =>
    c.json(await keepSkill(deps, c.get('account'), await body(c), c.req.param('key'))),
  );
  app.delete('/v1/skills/:key', async (c) => {
    await removeSkill(deps, c.get('account'), c.req.param('key'));
    return c.body(null, 204);
  });

  app.get('/v1/projects/:slug/skills', async (c) =>
    c.json<ProjectSkillsResponse>(await projectSkills(deps, c.get('account'), c.req.param('slug'))),
  );
  app.put('/v1/projects/:slug/skills/:key', async (c) => {
    const { on } = await body(c);
    await turnSkill(deps, c.get('account'), c.req.param('slug'), c.req.param('key'), on);
    return c.body(null, 204);
  });
  return app;
}
