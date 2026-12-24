import { MEASURE_PERIODS, type MeasuresResponse } from '@pono/contracts';
import { AppError, withAccount } from '@pono/platform';
import { findProject } from '@pono/projects';
import {
  FIGURES_TELLER,
  figureRequest,
  FRESH_MS,
  isEmpty,
  periods,
  setupRequest,
  TELLER,
  whatOf,
  valued,
  type Figures,
  type Period,
} from './domain.ts';
import { readOwn } from './own.ts';
import type { MeasuresDeps, Person } from './ports.ts';

interface Reading {
  source: string;
  figures: Record<string, Figures> | null;
  read_at: Date | null;
  tried_at: Date;
  problem: string | null;
}

/** What is asked at a distance: the audience tool, or the application itself. */
interface Source {
  kind: 'audience' | 'app';
  source: string;
  read(now: Period, before: Period): Promise<Figures>;
  problemOf(error: unknown): string;
}

/** Two people who look at once read the tool once. */
const reading = new Map<string, Promise<Reading>>();

async function readSource(
  deps: MeasuresDeps,
  accountId: string,
  projectId: string,
  from: Source,
  again: boolean,
): Promise<Reading> {
  const at = deps.now?.() ?? new Date();
  const kept = await withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<Reading>(
      'select source, figures, read_at, tried_at, problem from measure_readings where project_id = $1 and kind = $2',
      [projectId, from.kind],
    );
    return found.rows[0]?.source === from.source ? found.rows[0] : null;
  });
  // Asking again is for a source that failed, or that had nothing to say yet.
  const may = again && kept && (kept.problem || isEmpty(kept.figures));
  if (kept && +at - +kept.tried_at < FRESH_MS && !may) return kept;
  const read = await Promise.all(
    MEASURE_PERIODS.map(async (days) => {
      const { now, before } = periods(at, days);
      return [String(days), await from.read(now, before)] as const;
    }),
  ).then(
    (all) => ({ figures: Object.fromEntries(all), read_at: at, problem: null }),
    (error: unknown) => {
      const problem = from.problemOf(error);
      if (problem.endsWith('_unreachable')) deps.onFailure?.('measure_read', error);
      return { figures: kept?.figures ?? null, read_at: kept?.read_at ?? null, problem };
    },
  );
  const row: Reading = { source: from.source, tried_at: at, ...read };
  await withAccount(deps.db, accountId, (c) =>
    c.query(
      `insert into measure_readings (project_id, account_id, source, figures, read_at, tried_at, problem, kind)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (project_id, kind) do update set source = excluded.source, figures = excluded.figures,
         read_at = excluded.read_at, tried_at = excluded.tried_at, problem = excluded.problem`,
      [
        projectId,
        accountId,
        row.source,
        row.figures && JSON.stringify(row.figures),
        row.read_at,
        row.tried_at,
        row.problem,
        from.kind,
      ],
    ),
  );
  return row;
}

function readOnce(...args: Parameters<typeof readSource>): Promise<Reading> {
  const key = `${args[2]} ${args[3].kind} ${args[3].source}`;
  const running = reading.get(key);
  if (running) return running;
  const mine = readSource(...args).finally(() => reading.delete(key));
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
  const tells = paths === null || paths.includes(FIGURES_TELLER);
  const host = live?.host;
  const ask = (from: Source) => readOnce(deps, person.id, project.id, from, again);
  const [read, app, own, setupSpec, figureSpec] = await Promise.all([
    live && audience ? ask({ ...audience, kind: 'audience', problemOf: deps.problemOf }) : null,
    // A new release may tell other figures: it is read at once.
    live && host && tells
      ? ask({
          kind: 'app',
          source: `${host} ${live.since.toISOString()}`,
          read: (now, before) => readOwn(deps.own, project.id, host, now, before),
          problemOf: (error) => (error as { code: string }).code,
        })
      : null,
    Promise.all(
      deps.sources.map(async (source) =>
        valued(source.measures, 'pono', live ? await source.read(project.id, window, paths) : null),
      ),
    ),
    setupOf(deps, person.id, project.id, 'visits'),
    setupOf(deps, person.id, project.id, 'figure'),
  ]);
  const figures = read?.figures?.[String(days)] ?? null;
  const told = app?.figures?.[String(days)] ?? null;
  return {
    days,
    live: Boolean(live),
    tool: audience && { name: audience.name, page: audience.page },
    ready: paths === null || paths.includes(TELLER),
    setupSpec,
    sending: Boolean(live && audience && live.since > audience.chosenAt),
    measures: [
      ...(audience ? valued(audience.measures, 'audience', figures) : []),
      ...valued(told?.measures ?? [], 'app', told),
      ...own.flat(),
    ],
    since: {
      audience:
        live && audience ? new Date(Math.max(+live.first, +audience.chosenAt)).toISOString() : null,
      app: live ? live.first.toISOString() : null,
    },
    app: {
      ready: tells,
      setupSpec: figureSpec,
      readAt: app?.read_at ? new Date(app.read_at).toISOString() : null,
      problem: app?.problem ?? null,
      empty: Boolean(told?.measures?.length && isEmpty(app?.figures ?? null)),
    },
    tops: figures?.tops ?? [],
    readAt: read?.read_at ? new Date(read.read_at).toISOString() : null,
    problem: read?.problem ?? null,
    empty: Boolean(read?.figures && isEmpty(read.figures)),
  };
}

type Kind = 'visits' | 'figure';

const setupOf = (deps: MeasuresDeps, accountId: string, projectId: string, kind: Kind) =>
  withAccount(deps.db, accountId, async (c) => {
    const found = await c.query<{ id: string }>(
      `select s.id from measure_setups u join specs s on s.id = u.spec_id
       where u.project_id = $1 and u.kind = $2 and s.state not in ('abandoned', 'on_staging')`,
      [projectId, kind],
    );
    return found.rows[0]?.id ?? null;
  });

const keepSetup = (
  deps: MeasuresDeps,
  accountId: string,
  projectId: string,
  kind: Kind,
  specId: string,
) =>
  withAccount(deps.db, accountId, (c) =>
    c.query(
      `insert into measure_setups (project_id, account_id, spec_id, kind) values ($1, $2, $3, $4)
       on conflict (project_id, kind) do update set spec_id = excluded.spec_id`,
      [projectId, accountId, specId, kind],
    ),
  );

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
    const known = await setupOf(deps, person.id, project.id, 'visits');
    if (known) return { spec: known };
    if ((await deps.paths(project.id))?.includes(TELLER)) throw new AppError('measures_ready', 409);
    const spec = await deps.ask(person, slug, setupRequest(lang, audience.name), source);
    await keepSetup(deps, person.id, project.id, 'visits', spec.id);
    deps.onMoved?.(project.id);
    return { spec: spec.id };
  } finally {
    asking.delete(project.id);
  }
}

/** The person says in their words what the application should count: a spec starts. */
export async function askFigure(
  deps: MeasuresDeps,
  person: Person,
  slug: string,
  raw: unknown,
  lang: 'fr' | 'en',
  source: 'console' | 'assistant',
): Promise<{ spec: string }> {
  const project = await findProject(deps.db, person.id, slug);
  const what = whatOf(raw);
  if (!what) throw new AppError('figure_what', 400);
  const key = `${project.id} ${what}`;
  if (asking.has(key)) throw new AppError('figure_asked', 409);
  asking.add(key);
  try {
    const spec = await deps.ask(person, slug, figureRequest(lang, what), source);
    await keepSetup(deps, person.id, project.id, 'figure', spec.id);
    deps.onMoved?.(project.id);
    return { spec: spec.id };
  } finally {
    asking.delete(key);
  }
}
