/**
 * The plan of the v2 → v3 migration (spec 033, D-046): what each person and project of the v2
 * becomes in the v3. Pure: the script reads both databases and gives the rows.
 */
export interface V2Project {
  name: string;
  /** `owner/name` on the code host. */
  repository: string;
  /** Where the v2 deployed it, or null. */
  hosting: string | null;
  /** The login of the person who owns it. */
  owner: string;
}

export interface V3State {
  /** Logins with a v3 account. */
  accounts: readonly string[];
  /** Repositories already in a v3 project, as `login → owner/name`. */
  repositories: readonly { login: string; repository: string }[];
}

export type PlanItem =
  | { kind: 'account'; login: string; state: 'present' | 'sign_in_first' }
  | {
      kind: 'project';
      login: string;
      name: string;
      repository: string;
      state: 'in_v3' | 'to_import' | 'no_account';
      /** The v2 host to take back once 025 says where applications run. */
      hosting: string | null;
    };

const lower = (value: string) => value.toLowerCase();

export function migrationPlan(
  people: readonly string[],
  projects: readonly V2Project[],
  v3: V3State,
): PlanItem[] {
  const accounts = new Set(v3.accounts.map(lower));
  const known = new Set(v3.repositories.map((r) => `${lower(r.login)} ${lower(r.repository)}`));
  const items: PlanItem[] = [];
  for (const login of people) {
    items.push({
      kind: 'account',
      login,
      state: accounts.has(lower(login)) ? 'present' : 'sign_in_first',
    });
    for (const project of projects.filter((p) => lower(p.owner) === lower(login))) {
      items.push({
        kind: 'project',
        login,
        name: project.name,
        repository: project.repository,
        hosting: project.hosting,
        state: !accounts.has(lower(login))
          ? 'no_account'
          : known.has(`${lower(login)} ${lower(project.repository)}`)
            ? 'in_v3'
            : 'to_import',
      });
    }
  }
  return items;
}

const SAID: Record<string, string> = {
  present: 'v3 account present',
  sign_in_first: 'no v3 account yet: the person signs in once, then run again',
  in_v3: 'already in the v3',
  to_import: 'to import (022 path)',
  no_account: 'waits for the account',
};

/** The plan as lines for the terminal: never a secret, never an address. */
export function planLines(items: readonly PlanItem[]): string[] {
  return items.map((item) =>
    item.kind === 'account'
      ? `account ${item.login}: ${SAID[item.state]}`
      : `  project ${item.name} (${item.repository}): ${SAID[item.state]}${
          item.hosting ? `; hosted on ${item.hosting} by the v2, to take back after 025` : ''
        }`,
  );
}

/** The repositories `--apply --only=a,b` may import: only those planned « to import ». */
export function chosen(
  items: readonly PlanItem[],
  only: readonly string[],
): Extract<PlanItem, { kind: 'project' }>[] {
  const wanted = new Set(only.map(lower));
  return items.filter(
    (item): item is Extract<PlanItem, { kind: 'project' }> =>
      item.kind === 'project' &&
      item.state === 'to_import' &&
      (wanted.has(lower(item.repository)) || wanted.has(lower(item.name))),
  );
}
