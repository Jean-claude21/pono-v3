import { MEASURE_PERIODS, type MeasuresResponse } from '@pono/contracts';
import { AppError, withAccount } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  FRESH_MS,
  isEmpty,
  periods,
  setupRequest,
  TELLER,
  valued,
  type Figures,
} from './domain.ts';
import type { Audience, MeasuresDeps, Person } from './ports.ts';

interface Reading {
  source: string;
  figures: Record<string, Figures> | null;
  read_at: Date | null;
  tried_at: Date;
  problem: string | null;
}

/** Two people who look at once read the tool once. */
const reading = new Map<string, Promise<Reading>>();

async function readTool(
  deps: MeasuresDeps,
  accountId: string,
  projectId: string,
  audience: Audience,
  again: boolean,
): Promise<Reading> {
  const at = deps.now?.() ?? new Date();
  const kept = await withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<Reading>(
      'select source, figures, read_at, tried_at, problem from measure_readings where project_id = $1',
      [projectId],
    );
    return found.rows[0]?.source === audience.source ? found.rows[0] : null;
  });
  // Asking again is for a tool that failed, or that had received no visit yet.
  const may = again && kept && (kept.problem || isEmpty(kept.figures));
  if (kept && +at - +kept.tried_at < FRESH_MS && !may) return kept;
  const read = await Promise.all(
    MEASURE_PERIODS.map(async (days) => {
      const { now, before } = periods(at, days);
      return [String(days), await audience.read(now, before)] as const;
    }),
  ).then(
    (all) => ({ figures: Object.fromEntries(all), read_at: at, problem: null }),
    (error: unknown) => {
      const problem = deps.problemOf(error);
      if (problem === 'tool_unreachable') deps.onFailure?.('measure_read', error);
      return { figures: kept?.figures ?? null, read_at: kept?.read_at ?? null, problem };
    },
  );
  const row: Reading = { source: audience.source, tried_at: at, ...read };
  await withAccount(deps.db, accountId, (c) =>
    c.query(
      `insert into measure_readings (project_id, account_id, source, figures, read_at, tried_at, problem)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (project_id) do update set source = excluded.source, figures = excluded.figures,
         read_at = excluded.read_at, tried_at = excluded.tried_at, problem = excluded.problem`,
      [
        projectId,
        accountId,
        row.source,
        row.figures && JSON.stringify(row.figures),
        row.read_at,
        row.tried_at,
        row.problem,
      ],
    ),
  );
  return row;
}

function readOnce(...args: Parameters<typeof readTool>): Promise<Reading> {
  const key = `${args[2]} ${args[3].source}`;
  const running = reading.get(key);
  if (running) return running;
  const mine = readTool(...args).finally(() => reading.delete(key));
  reading.set(key, mine);
  return mine;
}

/** The figures of a project over a period, and over the one before. */
export async function readMeasures(
  deps: MeasuresDeps,
  person: Pick<Person, 'id'>,
  slug: string,
  days: number,
  again = false,
): Promise<MeasuresResponse> {
  const project = await findProject(deps.db, person.id, slug);
  const [live, audience] = await Promise.all([deps.live(project.id), deps.audience(project.id)]);
  const paths = live ? await deps.paths(project.id).catch(() => null) : null;
  const window = periods(deps.now?.() ?? new Date(), days);
  const [read, own, setupSpec] = await Promise.all([
    live && audience ? readOnce(deps, person.id, project.id, audience, again) : null,
    Promise.all(
      deps.sources.map(async (source) =>
        valued(source.measures, 'pono', live ? await source.read(project.id, window, paths) : null),
      ),
    ),
    setupOf(deps, person.id, project.id),
  ]);
  const figures = read?.figures?.[String(days)] ?? null;
  return {
    days,
    live: Boolean(live),
    tool: audience && { name: audience.name, page: audience.page },
    ready: paths === null || paths.includes(TELLER),
    setupSpec,
    sending: Boolean(live && audience && live.since > audience.chosenAt),
    measures: [...(audience ? valued(audience.measures, 'audience', figures) : []), ...own.flat()],
    tops: figures?.tops ?? [],
    readAt: read?.read_at ? new Date(read.read_at).toISOString() : null,
    problem: read?.problem ?? null,
    empty: Boolean(read?.figures && isEmpty(read.figures)),
  };
}

const setupOf = (deps: MeasuresDeps, accountId: string, projectId: string) =>
  withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{ id: string }>(
      `select s.id from measure_setups u join specs s on s.id = u.spec_id
       where u.project_id = $1 and s.state not in ('abandoned', 'on_staging')`,
      [projectId],
    );
    return found.rows[0]?.id ?? null;
  });

const asking = new Set<string>();

/** An older application learns to tell its visits, in a spec, once. */
export async function askSetup(
  deps: MeasuresDeps,
  person: Person,
  slug: string,
  lang: 'fr' | 'en',
  source: 'console' | 'assistant',
): Promise<{ spec: string }> {
  const project = await findProject(deps.db, person.id, slug);
  const audience = await deps.audience(project.id);
  if (!audience) throw new AppError('measures_no_tool', 409);
  if (asking.has(project.id)) throw new AppError('measures_ready', 409);
  asking.add(project.id);
  try {
    const known = await setupOf(deps, person.id, project.id);
    if (known) return { spec: known };
    if ((await deps.paths(project.id))?.includes(TELLER)) throw new AppError('measures_ready', 409);
    const spec = await deps.ask(person, slug, setupRequest(lang, audience.name), source);
    await withAccount(deps.db, person.id, (c) =>
      c.query(
        `insert into measure_setups (project_id, account_id, spec_id) values ($1, $2, $3)
         on conflict (project_id) do update set spec_id = excluded.spec_id`,
        [project.id, person.id, spec.id],
      ),
    );
    deps.onMoved?.(project.id);
    return { spec: spec.id };
  } finally {
    asking.delete(project.id);
  }
}
