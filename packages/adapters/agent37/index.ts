export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://api.agent37.com/v1';

/** The model the host includes in its sandboxes, and their variable that holds its key (064). */
export const HOST_MODEL = {
  baseUrl: 'https://api.agent37.com/llm/v1',
  keyVariable: 'AGENT37_MANAGED_TOKEN',
};

type HostStatus = 'provisioning' | 'running' | 'waking' | 'sleeping' | 'stopped' | 'failed';

/** Agent37's statuses in Pono's words (docs checked 2026-11-12, kept from Pono v2). */
export function hostStatus(status: string): HostStatus {
  switch (status) {
    case 'provisioning':
      return 'provisioning';
    case 'running':
    case 'starting':
    case 'restarting':
    case 'updating':
      return 'running';
    case 'waking':
      return 'waking';
    case 'sleeping':
      return 'sleeping';
    case 'stopping':
    case 'stopped':
      return 'stopped';
    default:
      return 'failed';
  }
}

class HostCallError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HostCallError';
  }
}

/**
 * Agent37 sandboxes for the projects (implements work's SandboxHost): the plain base template
 * (Node, Python, git; user `node`, no root, even on a virtual machine), Europe, 2 vCPU and 4 GB,
 * auto sleep, and no budget for the host's paid services: it is opened for a trial only (064).
 */
export function agent37Sandboxes(options: { apiKey: string; region?: 'eu' | 'us'; fetch?: Fetch }) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const region = options.region ?? 'eu';
  async function call<T>(
    path: string,
    method = 'GET',
    body?: unknown,
    timeoutMs = 60_000,
  ): Promise<T> {
    const response = await http(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${options.apiKey}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    if (!response.ok) {
      // The host's message may quote the request; only the status and the path are kept.
      throw new HostCallError(
        response.status,
        `sandbox host ${method} ${path.split('?')[0]}: ${response.status}`,
      );
    }
    return (text ? JSON.parse(text) : {}) as T;
  }

  return {
    base: {
      home: '/home/node',
      path: '/home/node/pono/node_modules/.bin:/usr/local/bin:/usr/bin:/bin',
    },
    async create(input: { name: string; metadata: Record<string, string>; idleMinutes: number }) {
      const answer = await call<{ id: string; status: string; region?: string }>(
        '/instances',
        'POST',
        {
          template: 'agent37-base',
          // Europe runs virtual machines only (host answer, 2026-12-18); the US also runs containers.
          ...(region === 'eu' ? { type: 'vm' } : {}),
          resources: { cpu: 2, memory: 4, disk: 4 },
          region,
          name: input.name.slice(0, 64),
          metadata: input.metadata,
          budget: { monthly_cap_micros: 0 },
          auto_sleep: true,
          idle_timeout_seconds: Math.max(300, input.idleMinutes * 60),
        },
        120_000,
      );
      return {
        externalId: answer.id,
        status: hostStatus(answer.status),
        region: answer.region ?? region,
      };
    },
    async status(externalId: string): Promise<HostStatus | null> {
      try {
        return hostStatus((await call<{ status: string }>(`/instances/${externalId}`)).status);
      } catch (error) {
        if (error instanceof HostCallError && error.status === 404) return null;
        throw error;
      }
    },
    async wake(externalId: string) {
      await call(`/instances/${externalId}/start`, 'POST');
    },
    async sleep(externalId: string) {
      await call(`/instances/${externalId}/sleep`, 'POST');
    },
    async destroy(externalId: string) {
      try {
        await call(`/instances/${externalId}`, 'DELETE');
      } catch (error) {
        if (!(error instanceof HostCallError && error.status === 404)) throw error;
      }
    },
    async setNetwork(externalId: string, allow: readonly string[]) {
      const body = {
        network: { allow: [...new Set(allow.map((d) => d.toLowerCase()))].slice(0, 100) },
      };
      try {
        await call(`/instances/${externalId}`, 'PATCH', body);
      } catch (error) {
        // 503 try_again: saved, applied within two minutes; asked once more to confirm.
        if (!(error instanceof HostCallError && error.status === 503)) throw error;
        await new Promise((r) => setTimeout(r, 5000));
        await call(`/instances/${externalId}`, 'PATCH', body);
      }
    },
    async run(externalId: string, command: string, timeoutMs = 120_000) {
      const answer = await call<{ exit_code: number; stdout: string; stderr: string }>(
        `/instances/${externalId}/exec`,
        'POST',
        { command },
        timeoutMs,
      );
      return {
        exitCode: answer.exit_code,
        stdout: answer.stdout ?? '',
        stderr: answer.stderr ?? '',
      };
    },
    async start(externalId: string, command: string, name: string) {
      await call(`/instances/${externalId}/exec`, 'POST', {
        command,
        background: true,
        name: name.slice(0, 40),
      });
    },
    async publishPort(externalId: string, port: number) {
      const listed = await call<
        { port: number; url: string }[] | { public_ports?: { port: number; url: string }[] }
      >(`/instances/${externalId}/public-ports`);
      const ports = Array.isArray(listed) ? listed : (listed.public_ports ?? []);
      const known = ports.find((p) => p.port === port);
      if (known) return { url: known.url };
      const opened = await call<{ url: string }>(`/instances/${externalId}/public-ports`, 'POST', {
        port,
        label: `pono-${port}`,
      });
      return { url: opened.url };
    },
    /** What each instance cost since the first of the UTC month, in micro-dollars (spec 013). */
    async monthSpend(now: Date): Promise<Map<string, number>> {
      const from = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
      const usage = await call<{ instances?: { id: string; total_micros: number }[] }>(
        `/usage?from=${from}`,
      );
      return new Map((usage.instances ?? []).map((i) => [i.id, i.total_micros]));
    },
    /** The host's meter of one instance's paid services this month; `null` when it is gone (064). */
    async meter(externalId: string): Promise<{ period: string; consumed: number } | null> {
      try {
        const budget = await call<{ monthly_period: string; monthly_consumed_micros: number }>(
          `/instances/${externalId}/budget`,
        );
        return { period: budget.monthly_period, consumed: budget.monthly_consumed_micros };
      } catch (error) {
        if (error instanceof HostCallError && error.status === 404) return null;
        throw error;
      }
    },
    /** What the instance's paid services cost over one month (`YYYY-MM`). */
    async monthTotal(externalId: string, period: string): Promise<number> {
      return (
        await call<{ total_micros: number }>(`/instances/${externalId}/usage?month=${period}`)
      ).total_micros;
    },
    /** The most those services may cost this month. */
    async setCap(externalId: string, micros: number) {
      await call(`/instances/${externalId}/budget`, 'PATCH', {
        monthly_cap_micros: Math.max(0, Math.round(micros)),
      });
    },
    async previewLink(externalId: string, port: number, ttlSeconds: number) {
      const answer = await call<{ url: string; expires_at: number }>(
        `/instances/${externalId}/signed-url`,
        'POST',
        { port, ttl_seconds: Math.min(Math.max(60, Math.round(ttlSeconds)), 7 * 24 * 3600) },
      );
      return { url: answer.url, expiresAt: new Date(answer.expires_at * 1000) };
    },
  };
}
