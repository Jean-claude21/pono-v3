import { Hono } from 'hono';
import type {
  SpecDetailResponse,
  SpecFilesResponse,
  SpecListResponse,
  SpecResponse,
} from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError, streamMoves, type Database } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  agentsFor,
  decideSpec,
  filesOf,
  followSpec,
  listSpecs,
  moveFirst,
  proposeSpec,
  setIndependent,
  specOf,
  startOn,
  type Spec,
  type SpecsDeps,
} from './application.ts';
import type { SpecWork } from './ports.ts';

export interface SpecsRoutesOptions {
  db: Database;
  deps: SpecsDeps | undefined;
  publicUrl: string;
}

type DeliveryView = NonNullable<SpecResponse['lastWork']>['delivery'];

const workView = (work: SpecWork) => ({
  id: work.id,
  state: work.state,
  failure: work.failure ?? null,
  resetsAt: work.resetsAt?.toISOString() ?? null,
  summary: work.summary,
  // The work feature keeps the exact shape the contract describes.
  delivery: work.delivery as DeliveryView,
  createdAt: work.createdAt.toISOString(),
  endedAt: work.endedAt?.toISOString() ?? null,
});

export const specView = (spec: Spec): SpecResponse => ({
  id: spec.id,
  projectSlug: spec.projectSlug,
  number: spec.number,
  branch: spec.branch,
  title: spec.title,
  request: spec.request,
  criteria: spec.criteria,
  tasks: spec.tasks,
  agent: spec.agent,
  state: spec.state,
  gate: spec.gate,
  prNumber: spec.prNumber,
  prUrl: spec.prUrl,
  failure: spec.failure,
  quota: spec.quota
    ? {
        until: spec.quota.until?.toISOString() ?? null,
        resumesAt: spec.quota.resumesAt?.toISOString() ?? null,
      }
    : null,
  autostart: spec.autostart
    ? { at: spec.autostart.at?.toISOString() ?? null, held: spec.autostart.held }
    : null,
  notBefore: spec.notBefore?.toISOString() ?? null,
  dateOff: spec.dateOff,
  accepting: spec.accepting,
  verdict: spec.verdict ? { ...spec.verdict, at: spec.verdict.at.toISOString() } : null,
  steps: spec.steps,
  passes: spec.passes,
  review: spec.review ? { ...spec.review, at: spec.review.at.toISOString() } : null,
  proposedBy: spec.proposedBy,
  proposer: spec.proposer,
  independent: spec.independent,
  askWaiting: spec.askWaiting,
  catchingUp: spec.catchingUp,
  lastWork: spec.lastWork ? workView(spec.lastWork) : null,
  createdAt: spec.createdAt.toISOString(),
  updatedAt: spec.updatedAt.toISOString(),
});

/** The console's specs (source « console »); the connector (011) calls the same use cases. */
export function specsRoutes({ db, deps, publicUrl }: SpecsRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use('/v1/projects/:slug/specs', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/specs/*', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  const ready = (): SpecsDeps => {
    if (!deps) throw new AppError('sandbox_unconfigured', 503);
    return deps;
  };

  app.get('/v1/projects/:slug/specs', async (c) => {
    const person = c.get('account');
    const slug = c.req.param('slug');
    const specs = await listSpecs(ready(), person, slug);
    const project = await findProject(db, person.id, slug);
    return c.json<SpecListResponse>({
      specs: specs.map(specView),
      agents: await agentsFor(ready(), person.id, project.id),
    });
  });
  app.post('/v1/projects/:slug/specs', async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    const spec = await proposeSpec(
      ready(),
      c.get('account'),
      c.req.param('slug'),
      input,
      'console',
    );
    return c.json<SpecResponse>(specView(spec), 201);
  });
  app.get('/v1/specs/:id', async (c) => {
    const detail = await specOf(
      ready(),
      c.get('account'),
      c.req.param('id'),
      c.req.query('checks') !== '0',
    );
    return c.json<SpecDetailResponse>({
      spec: specView(detail.spec),
      works: detail.works.map(workView),
      decisions: detail.decisions.map((d) => ({ ...d, at: d.at.toISOString() })),
      checks: detail.checks,
    });
  });
  app.post('/v1/specs/:id/decide', async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    const spec = await decideSpec(ready(), c.get('account'), c.req.param('id'), input, 'console');
    return c.json<SpecResponse>(specView(spec));
  });
  app.post('/v1/specs/:id/first', async (c) =>
    c.json<SpecResponse>(specView(await moveFirst(ready(), c.get('account'), c.req.param('id')))),
  );
  app.get('/v1/specs/:id/events', async (c) => {
    const { spec } = await specOf(ready(), c.get('account'), c.req.param('id'), false);
    return streamMoves(c, (tell) => followSpec(spec.id, tell));
  });
  app.get('/v1/specs/:id/files', async (c) =>
    c.json<SpecFilesResponse>(await filesOf(ready(), c.get('account'), c.req.param('id'))),
  );
  app.post('/v1/specs/:id/start-on', async (c) => {
    const input: unknown = await c.req.json().catch(() => null);
    const spec = await startOn(ready(), c.get('account'), c.req.param('id'), input, 'console');
    return c.json<SpecResponse>(specView(spec));
  });
  app.post('/v1/specs/:id/independent', async (c) => {
    const input = (await c.req.json().catch(() => null)) as { independent?: unknown } | null;
    const spec = await setIndependent(
      ready(),
      c.get('account'),
      c.req.param('id'),
      input?.independent !== false,
    );
    return c.json<SpecResponse>(specView(spec));
  });
  return app;
}
