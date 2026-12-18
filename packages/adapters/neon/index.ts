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
    async delete(id: string): Promise<void> {
      const response = await http(`${API}/projects/${id}`, { method: 'DELETE', headers });
      if (response.status !== 200 && response.status !== 404) {
        throw new Error(`Neon delete project: ${response.status}`);
      }
    },
  };
}
export { neonBranches } from './branches.ts';
