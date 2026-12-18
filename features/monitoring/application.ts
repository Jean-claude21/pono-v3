import { withSystem, type Database } from '@pono/platform';
import { incidentKey, monthStart, sanitize } from './domain.ts';
import type { DatabaseUsageSource, HealthCheck, InstancesSource, SpendSource } from './ports.ts';

export interface MonitoringDeps {
  db: Database;
  checks: HealthCheck[];
  spend?: SpendSource | undefined;
  databases?: DatabaseUsageSource | undefined;
  instances?: InstancesSource | undefined;
  now?: () => Date;
}

/** Keeps one of Pono's errors, grouped with the same kind and code. Never throws. */
export async function recordIncident(
  db: Database,
  input: { kind: string; code: string; message?: string },
): Promise<void> {
  const sample = sanitize(input.message ?? '');
  await withSystem(db, (c) =>
    c.query(
      `insert into incidents (key, kind, code, sample) values ($1, $2, $3, $4)
       on conflict (key) do update set count = incidents.count + 1, last_at = now(),
         sample = case when excluded.sample = '' then incidents.sample else excluded.sample end`,
      [
        incidentKey(input.kind, input.code),
        input.kind.slice(0, 40),
        input.code.slice(0, 80),
        sample,
      ],
    ),
  ).catch(() => undefined);
}

export interface Incident {
  kind: string;
  code: string;
  sample: string;
  count: number;
  firstAt: Date;
  lastAt: Date;
}

export async function incidents(db: Database): Promise<Incident[]> {
  return withSystem(db, async (c) => {
    const found = await c.query<{
      kind: string;
      code: string;
      sample: string;
      count: number;
      first_at: Date;
      last_at: Date;
    }>(
      'select kind, code, sample, count, first_at, last_at from incidents order by last_at desc limit 50',
    );
    return found.rows.map((r) => ({
      kind: r.kind,
      code: r.code,
      sample: r.sample,
      count: r.count,
      firstAt: r.first_at,
      lastAt: r.last_at,
    }));
  });
}

export interface HealthResult {
  name: HealthCheck['name'];
  ok: boolean;
  ms: number;
  detail: string | null;
}

/** Each dependency checked now, at most eight seconds each; a failure is said, never thrown. */
export async function health(deps: Pick<MonitoringDeps, 'checks'>): Promise<HealthResult[]> {
  return Promise.all(
    deps.checks.map(async (probe) => {
      const t0 = Date.now();
      try {
        await Promise.race([
          probe.check(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 8000)),
        ]);
        return { name: probe.name, ok: true, ms: Date.now() - t0, detail: null };
      } catch (error) {
        return {
          name: probe.name,
          ok: false,
          ms: Date.now() - t0,
          detail: sanitize(String((error as Error).message ?? error)),
        };
      }
    }),
  );
}

/** The minutes the person's agent worked this month, and how many works. */
export async function minutesOf(
  db: Database,
  accountId: string,
  now: Date = new Date(),
): Promise<{ minutes: number; works: number }> {
  return withSystem(db, async (c) => {
    const found = await c.query<{ seconds: string | null; works: string }>(
      `select sum(extract(epoch from (coalesce(ended_at, now()) - coalesce(started_at, created_at)))) as seconds,
              count(*) as works
       from works where account_id = $1 and created_at >= $2 and created_at < $3`,
      [
        accountId,
        monthStart(now),
        new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
      ],
    );
    const row = found.rows[0];
    return { minutes: Math.round(Number(row?.seconds ?? 0) / 60), works: Number(row?.works ?? 0) };
  });
}

export interface Overview {
  health: HealthResult[];
  incidents: Incident[];
  costs: {
    available: boolean;
    totalMicros: number;
    capMicros: number;
    byProject: { projectSlug: string; login: string; micros: number }[];
    unknownMicros: number;
  };
  databases: {
    projectSlug: string;
    step: string;
    computeHours: number | null;
    storageGb: number | null;
  }[];
  minutes: { login: string; minutes: number; works: number }[];
}

/** The administrator's view: health now, errors, this month's costs and consumption, minutes. */
export async function overview(deps: MonitoringDeps): Promise<Overview> {
  const now = deps.now?.() ?? new Date();
  const [checked, errors] = await Promise.all([health(deps), incidents(deps.db)]);
  const logins = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ id: string; login: string }>('select id, login from accounts');
    return new Map(found.rows.map((r) => [r.id, r.login]));
  });
  // Spend at the sandbox host, tied to projects through every instance they had.
  const costs: Overview['costs'] = {
    available: false,
    totalMicros: 0,
    capMicros: deps.spend?.monthlyCapMicros ?? 0,
    byProject: [],
    unknownMicros: 0,
  };
  if (deps.spend) {
    try {
      const spend = await deps.spend.monthSpend(now);
      const instances = deps.instances ? await deps.instances() : [];
      const byInstance = new Map(instances.map((i) => [i.externalId, i]));
      const byProject = new Map<string, { projectSlug: string; login: string; micros: number }>();
      for (const [externalId, micros] of spend) {
        costs.totalMicros += micros;
        const known = byInstance.get(externalId);
        if (!known) {
          costs.unknownMicros += micros;
          continue;
        }
        const line = byProject.get(known.projectId) ?? {
          projectSlug: known.projectSlug,
          login: logins.get(known.accountId) ?? '?',
          micros: 0,
        };
        line.micros += micros;
        byProject.set(known.projectId, line);
      }
      costs.byProject = [...byProject.values()].sort((a, b) => b.micros - a.micros);
      costs.available = true;
    } catch (error) {
      await recordIncident(deps.db, {
        kind: 'monitoring',
        code: 'spend_unavailable',
        message: String((error as Error).message),
      });
    }
  }
  // Database consumption, as the host measures it, for every project database.
  const rows = await withSystem(deps.db, async (c) => {
    const found = await c.query<{ slug: string; step: string; external_id: string }>(
      `select p.slug, r.step, r.external_id from project_resources r join projects p on p.id = r.project_id
       where r.step in ('database_production', 'database_staging') and r.external_id is not null order by p.slug, r.step`,
    );
    return found.rows;
  });
  const databases: Overview['databases'] = [];
  for (const row of rows) {
    const used = deps.databases
      ? await deps.databases.usage(row.external_id).catch(() => null)
      : null;
    databases.push({
      projectSlug: row.slug,
      step: row.step,
      computeHours: used?.computeHours ?? null,
      storageGb: used?.storageGb ?? null,
    });
  }
  const minutes = [];
  for (const [id, login] of logins) {
    const m = await minutesOf(deps.db, id, now);
    if (m.works) minutes.push({ login, ...m });
  }
  return {
    health: checked,
    incidents: errors,
    costs,
    databases,
    minutes: minutes.sort((a, b) => b.minutes - a.minutes),
  };
}
