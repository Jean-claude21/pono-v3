import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { neonDatabases } from './index.ts';

const apiKey = process.env.PONO_DATABASE_HOST_TOKEN;
const orgId = process.env.PONO_DATABASE_HOST_ORG;

// Against the real service, only when its key is given (never in CI): costs a few seconds of compute.
describe.skipIf(!apiKey || !orgId)('neonDatabases against Neon (005 C8)', () => {
  it('creates a database in Frankfurt at 0.25 CU that accepts a connection, then deletes it', async () => {
    const host = neonDatabases({ apiKey: apiKey!, orgId: orgId!, region: 'aws-eu-central-1' });
    const name = `pono-v3-contract-${randomBytes(3).toString('hex')}`;
    const created = await host.create(name);
    try {
      expect(created.region).toBe('aws-eu-central-1');
      const client = new pg.Client({ connectionString: created.connectionUri });
      await client.connect();
      expect((await client.query('select 1 as one')).rows[0].one).toBe(1);
      await client.end();
      const endpoints = (await (
        await fetch(`https://console.neon.tech/api/v2/projects/${created.id}/endpoints`, {
          headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json' },
        })
      ).json()) as {
        endpoints: { autoscaling_limit_min_cu: number; autoscaling_limit_max_cu: number }[];
      };
      expect(endpoints.endpoints[0]).toMatchObject({
        autoscaling_limit_min_cu: 0.25,
        autoscaling_limit_max_cu: 0.25,
      });
    } finally {
      await host.delete(created.id);
    }
    const gone = await fetch(`https://console.neon.tech/api/v2/projects/${created.id}`, {
      headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json' },
    });
    expect([404, 410]).toContain(gone.status);
  }, 60_000);
});
