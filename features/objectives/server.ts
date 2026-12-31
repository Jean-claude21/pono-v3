import { Hono } from 'hono';
import { MockupStyle, type ObjectivesResponse, type ProjectObjective } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError, type Database } from '@pono/platform';
import { mockupRequest } from './domain.ts';
import { objectiveSheets } from './read.ts';

type Person = AccountEnv['Variables']['account'];

/** What the mockup needs from the project, its photos and its specs: given by the server. */
export interface MockupMeans {
  project: (
    person: Person,
    slug: string,
  ) => Promise<{
    name: string;
    idea: string;
    frame: { objective?: ProjectObjective | null } | null;
  }>;
  /** Something was already asked of the agent. */
  asked: (person: Person, slug: string) => Promise<boolean>;
  photos: (person: Person, slug: string) => Promise<number>;
  launch: (
    person: Person,
    slug: string,
    spec: { title: string; request: string; criteria: string[] },
  ) => Promise<{ id: string }>;
}

export interface ObjectivesRoutesOptions {
  db: Database;
  publicUrl: string;
  mockup?: MockupMeans;
}

/** The sheets for the console's conversation, and the first mockup (spec 072). */
export function objectivesRoutes({
  db,
  publicUrl,
  mockup,
}: Readonly<ObjectivesRoutesOptions>): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use('/v1/objectives', requireSession(db, { terms: true }));
  app.get('/v1/objectives', (c) => c.json<ObjectivesResponse>({ sheets: objectiveSheets() }));

  app.use('/v1/projects/:slug/mockup', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.post('/v1/projects/:slug/mockup', async (c) => {
    if (!mockup) throw new AppError('sandbox_unconfigured', 503);
    const style = MockupStyle.safeParse(await c.req.json().catch(() => null));
    if (!style.success) throw new AppError('invalid_style', 400);
    const person = c.get('account');
    const slug = c.req.param('slug');
    const project = await mockup.project(person, slug);
    const objective = project.frame?.objective;
    if (!objective) throw new AppError('no_objective', 409);
    if (await mockup.asked(person, slug)) throw new AppError('mockup_asked', 409);
    const spec = await mockup.launch(
      person,
      slug,
      mockupRequest(
        objectiveSheets(),
        { name: project.name, idea: project.idea, objective },
        { ...style.data, photos: await mockup.photos(person, slug) },
        objective.lang,
      ),
    );
    return c.json({ id: spec.id }, 201);
  });
  return app;
}
