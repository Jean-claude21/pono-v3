export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://console.neon.tech/api/v2';

/**
 * Database branches in a project's staging database (proof E5): each with its own endpoint at
 * 0.25 CU and its own password (a branch copies its parent's passwords: refreshed at once, so its
 * credentials are worth nothing on the parent). Implements work's DatabaseBranches.
 */
export function neonBranches(options: {
  apiKey: string;
  fetch?: Fetch;
  pause?: (ms: number) => Promise<void>;
}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const pause = options.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const headers = {
    accept: 'application/json',
    authorization: `Bearer ${options.apiKey}`,
    'content-type': 'application/json',
  };
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await http(`${API}${path}`, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) {
      throw Object.assign(new Error(`database host ${method}: ${response.status}`), {
        status: response.status,
        code:
          response.status === 422 || response.status === 409
            ? 'database_branches_full'
            : 'host_failed',
      });
    }
    return data;
  }
  async function settled(projectId: string, operations: { id: string }[] = []) {
    for (const op of operations) {
      for (let i = 0; i < 60; i += 1) {
        const { operation } = await call<{ operation: { status: string } }>(
          'GET',
          `/projects/${projectId}/operations/${op.id}`,
        );
        if (operation.status === 'finished') break;
        if (operation.status === 'failed' || operation.status === 'error')
          throw Object.assign(new Error('database host operation failed'), { code: 'host_failed' });
        await pause(1000);
      }
    }
  }
  return {
    agentHint:
      "DATABASE_URL is this branch's own database. Port 5432 is closed in this sandbox: connect with @neondatabase/serverless over WebSocket (Pool or Client, port 443), not with a TCP driver.",
    async create(
      databaseId: string,
      name: string,
    ): Promise<{ id: string; host: string; connectionUri: string }> {
      const made = await call<{
        branch: { id: string };
        endpoints: { host: string }[];
        operations: { id: string }[];
        connection_uris?: { connection_uri: string }[];
      }>('POST', `/projects/${databaseId}/branches`, {
        branch: { name },
        endpoints: [
          { type: 'read_write', autoscaling_limit_min_cu: 0.25, autoscaling_limit_max_cu: 0.25 },
        ],
      });
      await settled(databaseId, made.operations);
      const uri = made.connection_uris?.[0]?.connection_uri;
      if (!uri)
        throw Object.assign(new Error('database host: no address'), { code: 'host_failed' });
      const address = new URL(uri);
      const reset = await call<{ role: { password: string }; operations?: { id: string }[] }>(
        'POST',
        `/projects/${databaseId}/branches/${made.branch.id}/roles/${encodeURIComponent(decodeURIComponent(address.username))}/reset_password`,
      );
      await settled(databaseId, reset.operations ?? []);
      address.password = encodeURIComponent(reset.role.password);
      return { id: made.branch.id, host: address.hostname, connectionUri: address.toString() };
    },
    async remove(databaseId: string, branchId: string): Promise<void> {
      try {
        const done = await call<{ operations?: { id: string }[] }>(
          'DELETE',
          `/projects/${databaseId}/branches/${branchId}`,
        );
        await settled(databaseId, done.operations ?? []);
      } catch (error) {
        if ((error as { status?: number }).status !== 404) throw error;
      }
    },
  };
}
