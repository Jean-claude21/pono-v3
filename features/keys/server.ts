import { Hono } from 'hono';
import type { AgentsResponse } from '@pono/contracts';
import { requireSession, sameOrigin, type AccountEnv } from '@pono/accounts';
import { AppError, type Database, type Vault } from '@pono/platform';
import { agentStatuses, connectAgent, disconnectAgent } from './application.ts';
import { isAgent, type Agent } from './domain.ts';

export interface KeysRoutesOptions {
  db: Database;
  /** Absent when PONO_SECRETS_KEY is not set: connecting then answers `vault_unconfigured`. */
  vault: Vault | undefined;
  publicUrl: string;
}

/** Console only: no MCP tool connects, reads or forgets an agent (v2 D-106). */
export function keysRoutes({ db, vault, publicUrl }: KeysRoutesOptions): Hono<AccountEnv> {
  const app = new Hono<AccountEnv>();
  app.use('/v1/agents', sameOrigin(publicUrl), requireSession(db, { terms: true }));
  app.use('/v1/agents/*', sameOrigin(publicUrl), requireSession(db, { terms: true }));

  const agentParam = (value: string): Agent => {
    if (!isAgent(value)) throw new AppError('not_found', 404);
    return value;
  };

  app.get('/v1/agents', async (c) => {
    const statuses = await agentStatuses(db, c.get('account').id);
    return c.json<AgentsResponse>({
      agents: statuses.map((s) => ({
        agent: s.agent,
        connectedAt: s.connectedAt?.toISOString() ?? null,
        endsAt: s.endsAt?.toISOString() ?? null,
        quotas: s.quotas.map((q) => ({
          window: q.window,
          usedPercent: q.usedPercent,
          resetsAt: q.resetsAt?.toISOString() ?? null,
          observedAt: q.observedAt.toISOString(),
        })),
      })),
    });
  });

  app.put('/v1/agents/:agent', async (c) => {
    if (!vault) throw new AppError('vault_unconfigured', 503);
    const agent = agentParam(c.req.param('agent'));
    const body = (await c.req.json().catch(() => ({}))) as { secret?: unknown };
    if (typeof body.secret !== 'string') throw new AppError('not_a_subscription_token', 400);
    await connectAgent(db, vault, c.get('account'), agent, body.secret);
    return c.body(null, 204);
  });

  app.delete('/v1/agents/:agent', async (c) => {
    await disconnectAgent(db, c.get('account'), agentParam(c.req.param('agent')));
    return c.body(null, 204);
  });

  return app;
}
