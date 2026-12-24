import { Hono } from 'hono';
import type {
  InviteResponse,
  PeopleResponse,
  SharedProjectResponse,
  SharedProjectsResponse,
  SharedRoadmapResponse,
  SharedSpec,
  SharedSpecResponse,
} from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import {
  acceptInvite,
  cancelInvite,
  changeRole,
  invite,
  readInvite,
  readPeople,
  removeMember,
} from './people.ts';
import {
  leaveShared,
  sharedProject,
  sharedProjects,
  sharedProof,
  sharedPropose,
  sharedRoadmap,
  sharedSpec,
  type MembersDeps,
} from './shared.ts';

/** The owner's people, the invitation, and the member's own doors: no route of the owner changes. */
export function membersRoutes({ deps }: { deps: MembersDeps }): Hono<AccountEnv> {
  const { db } = deps;
  const app = new Hono<AccountEnv>();
  const people = '/v1/projects/:slug/people';
  for (const path of [people, `${people}/*`, '/v1/invites/*', '/v1/shared', '/v1/shared/*'])
    app.use(path, sameOrigin(deps.publicUrl), requireSession(db, { terms: true }));
  const body = (c: { req: { json(): Promise<unknown> } }): Promise<unknown> =>
    c.req.json().catch(() => null);

  app.get(people, async (c) =>
    c.json<PeopleResponse>(await readPeople(db, c.get('account'), c.req.param('slug'))),
  );
  app.post(`${people}/invites`, async (c) =>
    c.json(await invite(deps, c.get('account'), c.req.param('slug'), await body(c)), 201),
  );
  app.delete(`${people}/invites/:id`, async (c) => {
    await cancelInvite(db, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });
  app.put(`${people}/:id`, async (c) => {
    const { slug, id } = c.req.param();
    await changeRole(db, c.get('account'), slug, id, await body(c));
    return c.body(null, 204);
  });
  app.delete(`${people}/:id`, async (c) => {
    await removeMember(db, c.get('account'), c.req.param('slug'), c.req.param('id'));
    return c.body(null, 204);
  });

  app.get('/v1/invites/:token', async (c) =>
    c.json<InviteResponse>(await readInvite(db, c.get('account'), c.req.param('token'))),
  );
  app.post('/v1/invites/:token/accept', async (c) =>
    c.json(await acceptInvite(db, c.get('account'), c.req.param('token'))),
  );

  app.get('/v1/shared', async (c) =>
    c.json<SharedProjectsResponse>(await sharedProjects(db, c.get('account'))),
  );
  app.get('/v1/shared/:project', async (c) =>
    c.json<SharedProjectResponse>(
      await sharedProject(deps, c.get('account'), c.req.param('project')),
    ),
  );
  app.get('/v1/shared/:project/roadmap', async (c) =>
    c.json<SharedRoadmapResponse>(
      await sharedRoadmap(deps, c.get('account'), c.req.param('project')),
    ),
  );
  app.post('/v1/shared/:project/specs', async (c) =>
    c.json<SharedSpec>(
      await sharedPropose(deps, c.get('account'), c.req.param('project'), await body(c)),
      201,
    ),
  );
  app.get('/v1/shared/:project/specs/:id', async (c) => {
    const { project, id } = c.req.param();
    return c.json<SharedSpecResponse>(await sharedSpec(deps, c.get('account'), project, id));
  });
  app.get('/v1/shared/:project/works/:work/proofs/:n', async (c) => {
    const { project, work, n } = c.req.param();
    const { mime, bytes } = await sharedProof(deps, c.get('account'), project, work, Number(n));
    return c.body(new Uint8Array(bytes), 200, {
      'content-type': mime,
      // Never kept: an access taken back closes the captures too.
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    });
  });
  app.post('/v1/shared/:project/leave', async (c) => {
    await leaveShared(db, c.get('account'), c.req.param('project'));
    return c.body(null, 204);
  });
  return app;
}
