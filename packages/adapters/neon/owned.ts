import { neonBranches } from './branches.ts';
import { neonDatabases } from './index.ts';
import { neonSnapshots } from './snapshots.ts';

/** The account a project's databases live on, when it is the person's own. */
type AccessOf = (
  of: { projectId: string } | { databaseId: string },
) => Promise<{ key: string; place: string } | null>;

/**
 * The project databases, each reached with the key of the account it lives on (spec 038d): the
 * person's own when the project was created with it, otherwise Pono's.
 */
export function ownedDatabases(
  pono: { apiKey: string; orgId: string; region: string },
  accessOf: AccessOf,
) {
  const host = neonDatabases(pono);
  const hostFor = async (of: Parameters<AccessOf>[0]) => {
    const own = await accessOf(of);
    return own ? neonDatabases({ apiKey: own.key, orgId: own.place, region: pono.region }) : host;
  };
  return {
    create: async (name: string, projectId: string) => (await hostFor({ projectId })).create(name),
    delete: async (id: string) => (await hostFor({ databaseId: id })).delete(id),
    usage: async (id: string) => (await hostFor({ databaseId: id })).usage(id),
    /** Pono's own account only. */
    check: () => host.check(),
    offer: (id: string) => host.offer(id),
  };
}

/** The same for the branches of a staging database. */
export function ownedBranches(pono: { apiKey: string }, accessOf: AccessOf) {
  const host = neonBranches(pono);
  const hostFor = async (databaseId: string) => {
    const own = await accessOf({ databaseId });
    return own ? neonBranches({ apiKey: own.key }) : host;
  };
  return {
    agentHint: host.agentHint,
    create: async (databaseId: string, name: string) =>
      (await hostFor(databaseId)).create(databaseId, name),
    remove: async (databaseId: string, branchId: string) =>
      (await hostFor(databaseId)).remove(databaseId, branchId),
  };
}

/** The same for the copies of a production database (spec 026). */
export function ownedSnapshots(pono: { apiKey: string }, accessOf: AccessOf) {
  const hostFor = async (databaseId: string) =>
    neonSnapshots({ apiKey: (await accessOf({ databaseId }))?.key ?? pono.apiKey });
  return {
    take: async (databaseId: string, name: string) =>
      (await hostFor(databaseId)).take(databaseId, name),
    clear: async (databaseId: string) => (await hostFor(databaseId)).clear(databaseId),
    restore: async (databaseId: string, id: string) =>
      (await hostFor(databaseId)).restore(databaseId, id),
    forget: async (databaseId: string, kept: string) =>
      (await hostFor(databaseId)).forget(databaseId, kept),
  };
}
