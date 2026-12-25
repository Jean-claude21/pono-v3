import type { BoardCard } from '@pono/contracts';
import type { Waiting } from './domain.ts';

export type Lane = BoardCard['lane'];

/** What the board needs to know of a spec that does not wait for the person (spec 053). */
export interface SpecFacts {
  id: string;
  number: string;
  projectId: string;
  state: 'proposed' | 'validated' | 'in_progress' | 'to_review' | 'on_staging';
  position: number;
  independent: boolean;
  failure: string | null;
  /** Words of the person kept until the agent is free. */
  asked: boolean;
  startsAt: Date | null;
  notBefore: Date | null;
  resumeAt: Date | null;
  work: {
    kind: string;
    live: boolean;
    step: { text: string; at: Date } | null;
  } | null;
}

/** The lane of a spec: what waits for the person first, then where it stands. */
export function laneOf(spec: SpecFacts, waits: boolean, measured: boolean): Lane {
  if (waits) return 'you';
  if (spec.state === 'on_staging') return measured ? 'effect' : 'done';
  return spec.state === 'validated' || spec.state === 'proposed' ? 'todo' : 'doing';
}

/** Behind what a spec waits: the one being built or read, else the one before it in the queue. */
export function behind(spec: SpecFacts, others: readonly SpecFacts[]): string | null {
  const same = others.filter((o) => o.projectId === spec.projectId && o.id !== spec.id);
  const open =
    same.find((o) => o.state === 'in_progress') ??
    (spec.independent ? undefined : same.find((o) => o.state === 'to_review'));
  const before = same
    .filter((o) => o.state === 'validated' && !o.notBefore && o.position < spec.position)
    .sort((a, b) => b.position - a.position)[0];
  return (before ?? open)?.number ?? null;
}

export function startOf(
  spec: SpecFacts,
  others: readonly SpecFacts[],
  datesCut = false,
): NonNullable<BoardCard['start']> {
  const at = spec.notBefore ?? spec.startsAt;
  return {
    at: at?.toISOString() ?? null,
    after: at ? null : behind(spec, others),
    cut: datesCut && spec.notBefore !== null,
    failure: spec.failure,
  };
}

export function stepOf(spec: Pick<SpecFacts, 'state' | 'asked' | 'resumeAt' | 'work'>) {
  const { work } = spec;
  const step = (
    kind: NonNullable<BoardCard['step']>['kind'],
    text: string | null = null,
    at: Date | null = null,
  ): NonNullable<BoardCard['step']> => ({ kind, text, at: at?.toISOString() ?? null });
  if (work?.live)
    return work.kind === 'build'
      ? step('build', work.step?.text.slice(0, 160) ?? null, work.step?.at ?? null)
      : step('verify');
  if (spec.asked) return step('asked');
  if (spec.resumeAt) return step('resumes', null, spec.resumeAt);
  // Read and good, it waits for the code host's checks alone (057).
  return step(spec.state === 'to_review' ? 'verify' : 'build');
}

const URGENT: Waiting['kind'][] = ['secret', 'stuck', 'release', 'signal'];

/** What waits for the person in the order of « À décider », the keys of a project being one thing. */
export function waitsOf(items: readonly Waiting[]): (Waiting & { names: string[] })[] {
  const found: (Waiting & { names: string[] })[] = [];
  for (const item of items) {
    const keys =
      item.kind === 'secret'
        ? found.find((w) => w.kind === 'secret' && w.project.slug === item.project.slug)
        : undefined;
    if (keys) keys.names = [...new Set([...keys.names, item.subject])];
    else found.push({ ...item, names: item.kind === 'secret' ? [item.subject] : [] });
  }
  const urgent = (w: Waiting) => Number(w.repairs === true || URGENT.includes(w.kind));
  return found.sort((a, b) => urgent(b) - urgent(a) || +a.since - +b.since);
}
