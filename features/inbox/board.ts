import type { BoardCard, BoardResponse, CodingAgent } from '@pono/contracts';
import { withAccount, type Database } from '@pono/platform';
import { waitingFor, type InboxDeps } from './application.ts';
import { laneOf, startOf, stepOf, waitsOf, type SpecFacts } from './domain-board.ts';

/** What other features know of a delivered spec, wired in main.ts (spec 053). */
export interface BoardFacts {
  /** The specs in the versions people see now. */
  online(accountId: string): Promise<string[]>;
  /** The projects whose dates start nothing (spec 056). */
  datesCut?(accountId: string): Promise<string[]>;
  /** The specs tried for a goal, their effect not read yet (071). */
  measuring?(accountId: string): Promise<string[]>;
  /** The tries of goals whose effect was read. */
  effects(
    accountId: string,
  ): Promise<(NonNullable<BoardCard['effect']> & { specId: string; at: Date })[]>;
}

export interface BoardDeps extends Pick<InboxDeps, 'others'> {
  db: Database;
  board?: BoardFacts;
}

interface Row {
  id: string;
  project_id: string;
  number: string;
  title: string;
  state: SpecFacts['state'];
  position: string;
  independent: boolean;
  failure: string | null;
  proposed_by: NonNullable<BoardCard['by']>;
  agent: CodingAgent;
  asked: boolean;
  starts_at: Date | null;
  not_before: Date | null;
  resume_at: Date | null;
  updated_at: Date;
  slug: string;
  name: string;
  work_id: string | null;
  work_kind: string | null;
  work_state: string | null;
  work_agent: CodingAgent | null;
  step: string | null;
  step_at: Date | null;
}

const effectOf = ({
  specId: _,
  at: __,
  ...effect
}: NonNullable<BoardCard['effect']> & { specId: string; at: Date }) => effect;
const LIVE = ['starting', 'running'];
const factsOf = (row: Row): SpecFacts => ({
  id: row.id,
  number: row.number,
  projectId: row.project_id,
  state: row.state,
  position: Number(row.position),
  independent: row.independent,
  failure: row.failure,
  asked: row.asked,
  startsAt: row.starts_at,
  notBefore: row.not_before,
  resumeAt: row.resume_at,
  work: row.work_id
    ? {
        kind: row.work_kind ?? 'build',
        live: LIVE.includes(row.work_state ?? ''),
        step: row.step && row.step_at ? { text: row.step, at: row.step_at } : null,
      }
    : null,
});

/**
 * Every thing of the person's projects in one lane, read now (spec 053): nothing is filed, so nothing
 * can be filed wrong. `slug` keeps one project.
 */
export async function boardOf(
  deps: BoardDeps,
  accountId: string,
  slug: string | null = null,
): Promise<BoardResponse> {
  const [waiting, online, effects, cut, tried] = await Promise.all([
    waitingFor(deps, accountId),
    deps.board ? deps.board.online(accountId) : ([] as string[]),
    deps.board ? deps.board.effects(accountId) : [],
    deps.board?.datesCut ? deps.board.datesCut(accountId) : ([] as string[]),
    deps.board?.measuring ? deps.board.measuring(accountId) : ([] as string[]),
  ]);
  const { specs, works } = await withAccount(deps.db, accountId, async (c) => ({
    specs: (
      await c.query<Row>(
        `select s.id, s.project_id, s.number, s.title, s.state, s.position, s.independent, s.failure, s.proposed_by,
                s.agent, s.ask is not null as asked, s.starts_at, s.not_before, s.resume_at, s.updated_at,
                p.slug, p.name, w.id as work_id, w.kind as work_kind, w.state as work_state, w.agent as work_agent,
                e.step, e.at as step_at
         from specs s join projects p on p.id = s.project_id
         left join lateral (select id, kind, state, agent from works
                            where spec_id = s.id order by created_at desc limit 1) w on true
         left join lateral (select item->>'text' as step, at from work_events
                            where work_id = w.id and w.state = any ($3) and item->>'kind' = 'step'
                            order by seq desc limit 1) e on true
         where s.account_id = $1 and s.state <> 'abandoned' and ($2::text is null or p.slug = $2)
         order by s.position`,
        [accountId, slug, LIVE],
      )
    ).rows,
    works: (
      await c.query<{
        id: string;
        agent: CodingAgent;
        request: string;
        created_at: Date;
        slug: string;
        name: string;
      }>(
        `select w.id, w.agent, w.request, w.created_at, p.slug, p.name
         from works w join projects p on p.id = w.project_id
         where w.account_id = $1 and w.spec_id is null and w.kind = 'build' and w.state = any ($3)
           and ($2::text is null or p.slug = $2)`,
        [accountId, slug, LIVE],
      )
    ).rows,
  }));
  const facts = specs.map(factsOf);
  const waits = waitsOf(waiting.filter((w) => !slug || w.project.slug === slug));
  const cards: BoardCard[] = [];
  const blank = {
    number: null,
    specId: null,
    workId: null,
    by: null,
    agent: null,
    start: null,
    step: null,
    waiting: null,
    online: false,
    measuring: false,
    effect: null,
  } satisfies Partial<BoardCard>;

  for (const wait of waits) {
    const spec = specs.find((s) => wait.key.startsWith(`spec:${s.id}:`));
    // Kept by « À décider » but gone from the specs between the two readings: the next look says it.
    if (wait.key.startsWith('spec:') && !spec) continue;
    cards.push({
      ...blank,
      id: spec?.id ?? wait.key,
      lane: 'you',
      project: wait.project,
      number: spec?.number ?? null,
      title: spec?.title ?? wait.subject,
      specId: spec?.id ?? null,
      path: wait.path,
      at: wait.since.toISOString(),
      by: spec?.proposed_by ?? null,
      agent: spec ? (spec.work_agent ?? spec.agent) : null,
      waiting: {
        kind: wait.kind,
        verdict: wait.verdict,
        resumesAt: wait.resumesAt?.toISOString() ?? null,
        held: wait.held,
        ...(wait.from === undefined ? {} : { from: wait.from }),
        names: wait.names,
      },
    });
  }
  const mine = new Set(cards.map((card) => card.id));
  for (const work of works)
    cards.push({
      ...blank,
      id: work.id,
      lane: 'doing',
      project: { slug: work.slug, name: work.name },
      title: work.request.split('\n')[0]!.slice(0, 120),
      workId: work.id,
      path: `/projects/${work.slug}/works/${work.id}`,
      at: work.created_at.toISOString(),
      agent: work.agent,
      step: { kind: 'build', text: null, at: null },
    });
  const rest = specs.flatMap((row, i): BoardCard[] => {
    if (mine.has(row.id)) return [];
    const spec = facts[i]!;
    const read = effects
      .filter((e) => e.specId === row.id)
      .sort((a, b) => +b.at - +a.at)
      .at(0);
    const lane = laneOf(spec, false, read !== undefined);
    return [
      {
        ...blank,
        id: row.id,
        lane,
        project: { slug: row.slug, name: row.name },
        number: row.number,
        title: row.title,
        specId: row.id,
        workId: row.work_id,
        path: `/projects/${row.slug}/specs/${row.id}`,
        at: (lane === 'effect' && read ? read.at : row.updated_at).toISOString(),
        by: row.proposed_by,
        agent: row.work_agent ?? row.agent,
        start: lane === 'todo' ? startOf(spec, facts, cut.includes(row.project_id)) : null,
        step: lane === 'doing' ? stepOf(spec) : null,
        online: online.includes(row.id),
        measuring: lane === 'done' && online.includes(row.id) && tried.includes(row.id),
        effect: lane === 'effect' && read ? effectOf(read) : null,
      },
    ];
  });
  // What is delivered: the latest first; what is to come: in its order.
  const done = rest
    .filter((card) => card.lane === 'done' || card.lane === 'effect')
    .sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!));
  return { cards: [...cards, ...rest.filter((card) => !done.includes(card)), ...done] };
}
