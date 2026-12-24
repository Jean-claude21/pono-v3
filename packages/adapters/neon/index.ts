export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://console.neon.tech/api/v2';

/**
 * One Neon project per database, in Pono's organization: Postgres 17, 0.25 CU fixed (Kete rule),
 * asleep when unused. Implements the projects' DatabaseHost.
 */
export function neonDatabases(options: {
  apiKey: string;
  orgId: string;
  region: string;
  fetch?: Fetch;
}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const headers = {
    accept: 'application/json',
    authorization: `Bearer ${options.apiKey}`,
    'content-type': 'application/json',
  };
  return {
    async create(name: string): Promise<{ id: string; connectionUri: string; region: string }> {
      const response = await http(`${API}/projects`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          project: {
            name,
            org_id: options.orgId,
            region_id: options.region,
            pg_version: 17,
            default_endpoint_settings: {
              autoscaling_limit_min_cu: 0.25,
              autoscaling_limit_max_cu: 0.25,
            },
          },
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        project?: { id: string; region_id: string };
        connection_uris?: { connection_uri: string }[];
        message?: string;
      };
      const uri = data.connection_uris?.[0]?.connection_uri;
      if (response.status !== 201 || !data.project || !uri) {
        throw Object.assign(
          new Error(`Neon create project: ${response.status} ${data.message ?? ''}`),
          {
            code: 'host_failed',
          },
        );
      }
      return { id: data.project.id, connectionUri: uri, region: data.project.region_id };
    },
    /** What a database consumed this period, as the host measures it (spec 013). */
    async usage(
      id: string,
    ): Promise<{ computeHours: number; storageGb: number; periodEnd: Date | null }> {
      const [p, b] = await Promise.all([
        http(`${API}/projects/${id}`, { headers }).then(
          (r) =>
            r.json() as Promise<{
              project?: { compute_time_seconds?: number; quota_reset_at?: string | null };
            }>,
        ),
        http(`${API}/projects/${id}/branches`, { headers }).then(
          (r) =>
            r.json() as Promise<{
              branches?: { logical_size?: number }[];
            }>,
        ),
      ]);
      const round = (v: number) => Math.round(v * 1000) / 1000;
      const bytes = (b.branches ?? []).reduce((sum, x) => sum + (x.logical_size ?? 0), 0);
      return {
        computeHours: round((p.project?.compute_time_seconds ?? 0) / 3600),
        storageGb: round(bytes / 1024 ** 3),
        periodEnd: p.project?.quota_reset_at ? new Date(p.project.quota_reset_at) : null,
      };
    },
    /** Whether the host answers with this key (spec 013, health). */
    async check(): Promise<void> {
      const response = await http(`${API}/projects?limit=1&org_id=${options.orgId}`, { headers });
      if (!response.ok) throw new Error(`database host: ${response.status}`);
    },
    /** Lets a database go to another account (spec 030); the id it is accepted with, for an hour. */
    async offer(id: string): Promise<string> {
      const response = await http(`${API}/projects/${encodeURIComponent(id)}/transfer_requests`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ttl_seconds: 3600 }),
        signal: AbortSignal.timeout(30_000),
      });
      const made = (await response.json().catch(() => ({}))) as { id?: string };
      if (!response.ok || !made.id) throw new Error(`Neon offer project: ${response.status}`);
      return made.id;
    },
    async delete(id: string): Promise<void> {
      const response = await http(`${API}/projects/${id}`, { method: 'DELETE', headers });
      if (response.status !== 200 && response.status !== 404) {
        throw new Error(`Neon delete project: ${response.status}`);
      }
    },
  };
}
export { neonBranches } from './branches.ts';
export { ownedBranches, ownedDatabases, ownedSnapshots } from './owned.ts';
export { neonSnapshots } from './snapshots.ts';
export { neonTool } from './tool.ts';
