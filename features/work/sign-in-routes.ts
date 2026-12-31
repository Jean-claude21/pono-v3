import type { Hono } from 'hono';
import type { AccountEnv } from '@pono/accounts';
import {
  LinkedAgent,
  type SandboxAgentsResponse,
  type SandboxSignInResponse,
} from '@pono/contracts';
import { AppError } from '@pono/platform';
import {
  endAgentSignIn,
  finishAgentSignIn,
  projectSignIns,
  startAgentSignIn,
  type ProjectSignIn,
} from './agent-access.ts';
import type { WorkDeps } from './application.ts';

const shown = (s: ProjectSignIn) => ({
  agent: s.agent,
  signedInAt: s.signedInAt?.toISOString() ?? null,
  endsAt: s.endsAt?.toISOString() ?? null,
});

/**
 * The person's sign-in to an agent in a project's sandbox (spec 063). Console only, behind the
 * session and origin checks of `/v1/projects/:slug/sandbox/*`; no answer carries a credential.
 */
export function signInRoutes(app: Hono<AccountEnv>, ready: () => WorkDeps): void {
  const agentOf = (value: string) => {
    const agent = LinkedAgent.safeParse(value);
    if (!agent.success) throw new AppError('not_found', 404);
    return agent.data;
  };
  app.get('/v1/projects/:slug/sandbox/agents', async (c) =>
    c.json<SandboxAgentsResponse>({
      agents: (await projectSignIns(ready(), c.get('account'), c.req.param('slug'))).map(shown),
    }),
  );
  app.post('/v1/projects/:slug/sandbox/agents/:agent/sign-in', async (c) =>
    c.json<SandboxSignInResponse>(
      await startAgentSignIn(
        ready(),
        c.get('account'),
        c.req.param('slug'),
        agentOf(c.req.param('agent')),
      ),
    ),
  );
  app.post('/v1/projects/:slug/sandbox/agents/:agent/code', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { code?: unknown } | null;
    if (typeof body?.code !== 'string') throw new AppError('sign_in_code_invalid', 400);
    const kept = await finishAgentSignIn(
      ready(),
      c.get('account'),
      c.req.param('slug'),
      agentOf(c.req.param('agent')),
      body.code,
    );
    return c.json(shown(kept));
  });
  app.delete('/v1/projects/:slug/sandbox/agents/:agent', async (c) => {
    await endAgentSignIn(
      ready(),
      c.get('account'),
      c.req.param('slug'),
      agentOf(c.req.param('agent')),
    );
    return c.body(null, 204);
  });
}
