import type { MapResponse } from '@pono/contracts';
import { keptGoal } from '@pono/goals';
import { readHandover, type HandoverDeps } from '@pono/handover';
import { keptLoops } from '@pono/loops';
import { findProject, resources } from '@pono/projects';
import { servedSites } from '@pono/releases';
import { listSecrets } from '@pono/secrets';
import { chosenTools } from '@pono/tools';
import { projectAgents } from '@pono/work';
import { mapOf } from './domain.ts';

export interface MapDeps {
  db: HandoverDeps['db'];
  publicUrl: string;
  handover: HandoverDeps;
  /** The brand of the code host, and the names of the agents, given by `main.ts`. */
  code: string;
  agents: Readonly<Record<string, string>>;
}

/** What a project is really made of, from what Pono noted: no service is called (spec 044). */
export async function readMap(
  deps: MapDeps,
  person: { id: string; login: string },
  slug: string,
): Promise<MapResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const [owned, made, tools, sites, agents, keys, loops, goal] = await Promise.all([
    readHandover(deps.handover, person, slug),
    resources(deps.db, person.id, project.id),
    chosenTools(deps.handover.tools, person.id, project.id),
    servedSites(deps, person.id, project.id),
    projectAgents(deps.db, person.id, project.id),
    listSecrets(deps.handover.secrets, person, slug),
    keptLoops(deps.db, person.id, project.id),
    keptGoal(deps.db, person.id, project.id),
  ]);
  const checks = made.find((r) => r.step === 'ci')?.detail;
  const nameOf = (kind: string) =>
    deps.handover.tools.hosts.find((h) => h.id === kind)?.name ?? kind;
  return mapOf({
    agents: agents.map(({ agent }) => ({ agent, name: deps.agents[agent] ?? agent })),
    repository: owned.repository ? { kind: deps.code, ...owned.repository } : null,
    checks: checks === 'installed' || checks === 'existing',
    sites: sites.map((site) => ({ ...site, name: nameOf(site.kind) })),
    databases: owned.databases,
    domain: owned.domain,
    tools,
    // A key given with a tool belongs to that tool's block.
    services: keys.secrets.flatMap(({ name, scope, host, updatedAt }) =>
      host && !tools.some((t) => t.gives.includes(name))
        ? [{ scope, host, updatedAt: new Date(updatedAt) }]
        : [],
    ),
    loops,
    goal,
  });
}
