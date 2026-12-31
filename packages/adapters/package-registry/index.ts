export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const HOST = 'https://registry.npmjs.org';

/** The public package registry: known flaws and latest versions (spec 075). Names and versions only. */
export function publicPackageRegistry(options: { fetch?: Fetch } = {}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const read = async (path: string, init?: RequestInit): Promise<unknown> => {
    const response = await http(`${HOST}${path}`, { ...init, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`package registry: ${response.status}`);
    return response.json();
  };
  return {
    /** Whether a package of a lock file comes from here: a private one is never named outside. */
    serves: (resolved: string) => resolved.startsWith(`${HOST}/`),
    /** The published flaws of these exact versions. */
    async flaws(versions: Readonly<Record<string, readonly string[]>>) {
      const found = (await read('/-/npm/v1/security/advisories/bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(versions),
      })) as Record<string, { url?: string; title?: string; severity?: string }[]>;
      if (!found || typeof found !== 'object' || Array.isArray(found))
        throw new Error('package registry: unreadable answer');
      return Object.entries(found).flatMap(([name, all]) =>
        all.map((one) => ({
          name,
          title: String(one.title ?? ''),
          severity: String(one.severity ?? ''),
          url: String(one.url ?? ''),
        })),
      );
    },
    async latest(name: string): Promise<string | null> {
      const tags = (await read(`/-/package/${name.replace('/', '%2f')}/dist-tags`)) as {
        latest?: string;
      };
      return tags.latest ?? null;
    },
  };
}
