import { generateKeyPair } from 'node:crypto';
import { promisify } from 'node:util';

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const problem = (code: string, status: number) =>
  Object.assign(new Error(`hosting: ${status}`), { code, status });

interface Access {
  key: string;
  address: string | null;
}

/**
 * A key pair as Git reads it over SSH: the private half as PEM, the public one on one line. Made off
 * the main thread: it takes seconds on a busy server, and nobody else should wait for it.
 */
export async function sshKeyPair(): Promise<{ privateKey: string; publicKey: string }> {
  const pair = await promisify(generateKeyPair)('rsa', { modulusLength: 3072 });
  const { n, e } = pair.publicKey.export({ format: 'jwk' });
  const field = (bytes: Buffer) => {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(bytes.length);
    return Buffer.concat([size, bytes]);
  };
  // A number whose first bit is set would read as negative: one zero byte before it.
  const number = (raw: string) => {
    const bytes = Buffer.from(raw, 'base64url');
    return field(bytes[0]! & 0x80 ? Buffer.concat([Buffer.from([0]), bytes]) : bytes);
  };
  const wire = Buffer.concat([field(Buffer.from('ssh-rsa')), number(e!), number(n!)]);
  return {
    privateKey: pair.privateKey.export({ type: 'pkcs1', format: 'pem' }).toString(),
    publicKey: `ssh-rsa ${wire.toString('base64')}`,
  };
}

/** The lines of a build a person can read, the last ones. */
function readable(logs: string | null | undefined): string | null {
  try {
    const lines = JSON.parse(logs ?? '[]') as { output?: string; hidden?: boolean }[];
    return (
      lines
        .map((l) => String(l.output ?? '').trim())
        .filter(Boolean)
        .slice(-25)
        .join('\n') || null
    );
  } catch {
    return null;
  }
}

/**
 * The person's own Coolify server, as a hosting tool: implements the tools' ToolHost. `fetch` must
 * refuse private addresses and redirects: the address comes from the person.
 */
export function coolifyTool(options: { fetch: Fetch; pause?: (ms: number) => Promise<void> }) {
  const pause = options.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  async function call<T>(access: Access, method: string, path: string, body?: unknown) {
    const response = await options.fetch(`${access.address}/api/v1${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${access.key}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = (await response.json().catch(() => null)) as T | { message?: string } | null;
    if (response.ok && data) return data as T;
    const said = (data as { message?: string } | null)?.message ?? '';
    if (/disabled|not enabled/i.test(said)) throw problem('tool_api_off', response.status);
    if (response.status === 401) throw problem('tool_key_refused', 401);
    if (response.status === 403) throw problem('tool_key_limited', 403);
    // Another site, or a page instead of an answer.
    throw problem('tool_unreachable', response.status);
  }
  const get = <T>(access: Access, path: string) => call<T>(access, 'GET', path);
  const gone = (error: { status?: number }) => {
    if (error.status !== 404) throw error;
  };
  /** A site is a project and its application: `project/application`. */
  const parts = (id: string) => id.split('/') as [string, string];

  async function start(access: Access, id: string): Promise<string> {
    const asked = await call<{ deployments?: { deployment_uuid?: string }[] }>(
      access,
      'POST',
      `/deploy?uuid=${parts(id)[1]}&cancel_previous=building`,
    );
    const deployment = asked.deployments?.[0]?.deployment_uuid;
    if (!deployment) throw problem('tool_unreachable', 200);
    return deployment;
  }

  /** Sites (spec 025): one project per site, built from the repository's `Dockerfile`. */
  const sites = {
    needs: ['Dockerfile'],
    async key(access: Access, name: string) {
      const pair = await sshKeyPair();
      const made = await call<{ uuid: string }>(access, 'POST', '/security/keys', {
        name,
        private_key: pair.privateKey,
      });
      return { id: made.uuid, publicKey: pair.publicKey };
    },
    async create(
      access: Access,
      input: {
        name: string;
        place: string;
        keyId: string;
        repository: { ssh: string; branch: string };
      },
    ) {
      const project = await call<{ uuid: string }>(access, 'POST', '/projects', {
        name: input.name,
      });
      try {
        const made = await call<{ uuid: string; domains?: string | null }>(
          access,
          'POST',
          '/applications/private-deploy-key',
          {
            project_uuid: project.uuid,
            server_uuid: input.place,
            environment_name: 'production',
            private_key_uuid: input.keyId,
            git_repository: input.repository.ssh,
            git_branch: input.repository.branch,
            build_pack: 'dockerfile',
            dockerfile_location: '/Dockerfile',
            ports_exposes: '3000',
            name: input.name,
            is_auto_deploy_enabled: false,
            instant_deploy: false,
          },
        );
        const address = (made.domains ?? '').split(',')[0]!.trim();
        if (!address) throw problem('site_no_address', 422);
        return { id: `${project.uuid}/${made.uuid}`, address };
      } catch (error) {
        await call(access, 'DELETE', `/projects/${project.uuid}`).catch(() => undefined);
        throw error;
      }
    },
    async variables(
      access: Access,
      id: string,
      values: Readonly<Record<string, string>>,
      removed: readonly string[],
    ) {
      const base = `/applications/${parts(id)[1]}/envs`;
      await call(access, 'PATCH', `${base}/bulk`, {
        data: Object.entries(values).map(([key, value]) => ({
          key,
          value,
          is_preview: false,
          is_literal: true,
          is_multiline: value.includes('\n'),
        })),
      });
      if (!removed.length) return;
      for (const known of await get<{ uuid: string; key: string }[]>(access, base))
        if (removed.includes(known.key))
          await call(access, 'DELETE', `${base}/${known.uuid}`).catch(gone);
    },
    async deploy(access: Access, id: string) {
      // Going back may have fixed a commit: the branch as it is now again.
      await call(access, 'PATCH', `/applications/${parts(id)[1]}`, { git_commit_sha: 'HEAD' });
      return start(access, id);
    },
    /** The server reuses the image it kept for this commit, or builds that commit again. */
    async back(access: Access, id: string, to: { commit: string | null }) {
      if (!to.commit) throw problem('site_no_earlier', 409);
      await call(access, 'PATCH', `/applications/${parts(id)[1]}`, { git_commit_sha: to.commit });
      return start(access, id);
    },
    async state(access: Access, _id: string, deploy: string) {
      const read = await get<{ status: string; commit?: string | null; logs?: string | null }>(
        access,
        `/deployments/${deploy}`,
      );
      const state = ['queued', 'in_progress'].includes(read.status)
        ? ('building' as const)
        : read.status === 'finished'
          ? ('ready' as const)
          : ('failed' as const);
      return {
        state,
        commit: read.commit && read.commit !== 'HEAD' ? read.commit : null,
        reason: state === 'failed' ? readable(read.logs) : null,
      };
    },
    async log(access: Access, id: string) {
      const read = await get<{ logs?: string }>(
        access,
        `/applications/${parts(id)[1]}/logs?lines=200`,
      );
      return read.logs ?? '';
    },
    /** The person's own domain (spec 029): the server makes the certificate at the next deployment. */
    domains: {
      async records(
        _access: Access,
        _id: string,
        { names, addresses }: { names: readonly string[]; addresses: readonly string[] },
      ) {
        return addresses.length
          ? names.map((name) => ({ type: 'A' as const, name, value: addresses[0]! }))
          : [];
      },
      async set(
        access: Access,
        id: string,
        { names, address }: { names: readonly string[]; address: string },
      ) {
        await call(access, 'PATCH', `/applications/${parts(id)[1]}`, {
          domains: [...names.map((name) => `https://${name}`), address].join(','),
          // Towards « www » it would also send the server's own address to a name that does not exist.
          redirect: names[1]?.startsWith('www.') ? 'non-www' : 'both',
        }).catch((error: { status?: number }) => {
          throw error.status === 409 ? problem('domain_taken', 409) : error;
        });
      },
      secure: async () => true,
      async clear(access: Access, id: string, { address }: { address: string }) {
        await call(access, 'PATCH', `/applications/${parts(id)[1]}`, {
          domains: address,
          redirect: 'both',
        });
      },
    },
    async remove(access: Access, made: { id: string | null; keyId: string | null }) {
      if (made.id) {
        const [project, application] = parts(made.id);
        await call(access, 'DELETE', `/applications/${application}?docker_cleanup=false`).catch(
          gone,
        );
        // The project is refused while its application is being removed: a few tries.
        for (let i = 0; ; i += 1) {
          try {
            await call(access, 'DELETE', `/projects/${project}`).catch(gone);
            break;
          } catch (error) {
            if (i >= 5) throw error;
            await pause(3000);
          }
        }
      }
      if (made.keyId) await call(access, 'DELETE', `/security/keys/${made.keyId}`).catch(gone);
    },
  };
  return {
    sites,
    id: 'coolify',
    name: 'Coolify',
    categories: ['hosting'] as const,
    selfHosted: true,
    keyPage: '/security/api-tokens',
    async probe(access: { key: string; address: string | null }) {
      const [team, servers] = await Promise.all([
        get<{ name?: string }>(access, '/teams/current'),
        get<{ uuid: string; name: string }[]>(access, '/servers'),
      ]);
      if (!Array.isArray(servers)) throw problem('tool_unreachable', 200);
      return {
        identity: team.name || 'Coolify',
        places: servers.map((s) => ({ id: s.uuid, name: s.name })),
      };
    },
  };
}
