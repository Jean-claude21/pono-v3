export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = 'https://console.neon.tech/api/v2';
/** How Pono knows its own copies. */
const PREFIX = 'pono-release-';

/**
 * The copy of a production database taken before each release, and coming back to it (spec 026).
 * The application's address never changes. What the restoration replaces stays in a branch the
 * host makes; `drop` removes it later.
 */
export function neonSnapshots(options: {
  apiKey: string;
  fetch?: Fetch;
  pause?: (ms: number) => Promise<void>;
}) {
  const http = options.fetch ?? ((input, init) => fetch(input, init));
  const pause = options.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await http(`${API}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${options.apiKey}`,
        'content-type': 'application/json',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok)
      throw Object.assign(new Error(`database host ${method}: ${response.status}`), {
        status: response.status,
        full: /limit exceeded/i.test(data.message ?? ''),
        code: 'release_database_failed',
      });
    return data;
  }
  const gone = (error: { status?: number }) => {
    if (error.status !== 404) throw error;
  };
  async function settled(databaseId: string, operations: { id: string }[] = []) {
    for (const { id } of operations) {
      for (let i = 0; ; i += 1) {
        const { operation } = await call<{ operation: { status: string } }>(
          'GET',
          `/projects/${databaseId}/operations/${id}`,
        );
        if (['finished', 'skipped'].includes(operation.status)) break;
        if (['failed', 'error', 'cancelled'].includes(operation.status) || i >= 90)
          throw Object.assign(new Error('database host operation failed'), {
            code: 'release_database_failed',
          });
        await pause(1000);
      }
    }
  }
  const branches = async (databaseId: string) =>
    (
      await call<{ branches: { id: string; default?: boolean }[] }>(
        'GET',
        `/projects/${databaseId}/branches`,
      )
    ).branches;
  const main = async (databaseId: string) => {
    const found = (await branches(databaseId)).find((b) => b.default);
    if (!found)
      throw Object.assign(new Error('database host: no main branch'), {
        code: 'release_database_failed',
      });
    return found.id;
  };
  const drop = (databaseId: string, id: string) =>
    call('DELETE', `/projects/${databaseId}/snapshots/${id}`).then(() => undefined, gone);

  const own = async (databaseId: string) =>
    (
      await call<{ snapshots?: { id: string; name: string }[] }>(
        'GET',
        `/projects/${databaseId}/snapshots`,
      )
    ).snapshots
      ?.filter((s) => s.name.startsWith(PREFIX))
      .map((s) => s.id) ?? [];

  return {
    /** Copies the database as it is now; Pono's copy before goes, first when only one is allowed. */
    async take(databaseId: string, name: string): Promise<{ id: string; at: Date }> {
      const branch = await main(databaseId);
      let left = await own(databaseId);
      const make = () =>
        call<{ snapshot: { id: string; created_at: string }; operations?: { id: string }[] }>(
          'POST',
          `/projects/${databaseId}/branches/${branch}/snapshot?name=${encodeURIComponent(PREFIX + name)}`,
        );
      const clear = async () => {
        for (const id of left) await drop(databaseId, id);
        left = [];
      };
      const made = await make().catch(async (error: { full?: boolean }) => {
        // A copy the person made is never removed.
        if (!error.full || !left.length) throw error;
        await clear();
        return make();
      });
      await settled(databaseId, made.operations);
      await clear();
      return { id: made.snapshot.id, at: new Date(made.snapshot.created_at) };
    },
    /** Removes Pono's copies. */
    async clear(databaseId: string): Promise<void> {
      for (const id of await own(databaseId)) await drop(databaseId, id);
    },
    /** Puts the copy back in place; the id of the branch that keeps what it replaced. */
    async restore(databaseId: string, id: string): Promise<{ kept: string | null }> {
      const replaced = await main(databaseId);
      const made = await call<{ operations?: { id: string }[] }>(
        'POST',
        `/projects/${databaseId}/snapshots/${encodeURIComponent(id)}/restore`,
        { target_branch_id: replaced, finalize_restore: true },
      );
      await settled(databaseId, made.operations);
      const now = await branches(databaseId);
      return { kept: now.some((b) => b.id === replaced && !b.default) ? replaced : null };
    },
    /** Already gone counts as done; the main branch is never removed. */
    async forget(databaseId: string, kept: string): Promise<void> {
      if ((await main(databaseId)) === kept) return;
      await call('DELETE', `/projects/${databaseId}/branches/${encodeURIComponent(kept)}`).catch(
        gone,
      );
    },
  };
}
