import type { PlanFile, Roadmap, RoadmapEvent, RoadmapSpec, SpecAutostart } from '@pono/contracts';

/** Whether a text is a real day written `YYYY-MM-DD` (2027-02-30 is not). */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** The plan's dates that are not real days, each in one sentence (C1). */
export function dateProblems(plan: PlanFile): string[] {
  const problems: string[] = [];
  const check = (where: string, field: string, value: string | undefined) => {
    if (value !== undefined && !isDay(value))
      problems.push(`${where}, field ${field}: « ${value} » is not a day written YYYY-MM-DD.`);
  };
  plan.phases.forEach((phase, p) => {
    check(`phase ${p + 1}`, 'milestone', phase.milestone);
    phase.specs.forEach((spec, s) => {
      check(`phase ${p + 1}, spec ${s + 1}`, 'not_before', spec.not_before);
      check(`phase ${p + 1}, spec ${s + 1}`, 'due', spec.due);
    });
  });
  return problems;
}

/** What Pono knows of one of its specs, to join it to the plan's entry of the same number. */
export interface SpecFact {
  id: string;
  number: string;
  title: string;
  state: 'proposed' | 'validated' | 'in_progress' | 'to_review' | 'on_staging' | 'abandoned';
  gate: 'validate' | 'review' | 'stuck' | 'queued' | null;
  prNumber: number | null;
  prUrl: string | null;
  /** When it last changed, ISO. */
  updatedAt: string;
  /** The agent's usage limit stopped its last work (spec 017). */
  quota?: { until: string | null; resumesAt: string | null } | null;
  /** Pono starts it by itself in a window, or says why it cannot (spec 035). */
  autostart?: SpecAutostart | null;
}

/** « 016 », « 16 » and 16 name the same spec. */
export const planKey = (id: string) => (/^\d+$/.test(id) ? String(Number(id)) : id.toLowerCase());
const day = (value: string | undefined) => (value && isDay(value) ? value : null);
const WAITING = new Set(['validate', 'review', 'stuck']);
/** Not a decision: Pono starts it by itself, in a window (035) or once a usage limit lifts (037). */
const startsAlone = (fact: Pick<SpecFact, 'quota' | 'autostart'> | null) =>
  Boolean(fact?.quota?.resumesAt ?? fact?.autostart?.at);

/** Where a spec stands on the board: Pono's live state first, else what the plan says. */
function columnOf(state: string, fact: SpecFact | undefined): RoadmapSpec['column'] {
  if (fact) {
    if (fact.gate && WAITING.has(fact.gate) && !startsAlone(fact)) return 'decide';
    if (fact.state === 'on_staging') return 'done';
    if (fact.state === 'abandoned') return 'abandoned';
    if (fact.state === 'in_progress' || fact.state === 'validated') return 'doing';
  }
  if (state === 'done') return 'done';
  if (state === 'abandoned') return 'abandoned';
  if (state === 'waiting') return 'decide';
  if (state === 'in_progress') return 'doing';
  return 'todo';
}

const ponoOf = (fact: SpecFact | undefined): RoadmapSpec['pono'] =>
  fact
    ? {
        id: fact.id,
        number: fact.number,
        title: fact.title,
        state: fact.state,
        gate: fact.gate,
        prNumber: fact.prNumber,
        prUrl: fact.prUrl,
        quota: fact.quota ?? null,
        autostart: fact.autostart ?? null,
      }
    : null;

/**
 * The roadmap (C2): the plan's phases with their specs joined to Pono's, the board's columns, the next
 * decision and the dated events. `today` is `YYYY-MM-DD`. A phase is finished when every spec in it
 * is done or abandoned; a phase without specs is not finished.
 */
export function roadmap(plan: PlanFile, facts: SpecFact[], today: string): Roadmap {
  const byNumber = new Map(facts.map((f) => [planKey(f.number), f]));
  const used = new Set<string>();
  const events: RoadmapEvent[] = [];
  const phases = plan.phases.map((phase, index) => {
    const specs = phase.specs.map((spec): RoadmapSpec => {
      const fact = byNumber.get(planKey(spec.id));
      if (fact) used.add(fact.id);
      const notBefore = day(spec.not_before);
      const due = day(spec.due);
      const name = spec.name;
      if (notBefore)
        events.push({
          date: notBefore,
          kind: 'not_before',
          title: name,
          phase: index + 1,
          spec: spec.id,
        });
      if (due)
        events.push({ date: due, kind: 'due', title: name, phase: index + 1, spec: spec.id });
      return {
        id: spec.id,
        name,
        column: columnOf(spec.state, fact),
        notBefore,
        due,
        after: [],
        tool: spec.tool || null,
        phase: index + 1,
        pono: ponoOf(fact),
      };
    });
    const milestone = day(phase.milestone);
    if (milestone)
      events.push({
        date: milestone,
        kind: 'milestone',
        title: phase.title,
        phase: index + 1,
        spec: null,
      });
    return {
      number: index + 1,
      id: phase.id,
      title: phase.title,
      exit: phase.exit ?? null,
      milestone,
      specs,
      done: specs.filter((s) => s.column === 'done').length,
      finished:
        specs.length > 0 && specs.every((s) => s.column === 'done' || s.column === 'abandoned'),
    };
  });
  // What each spec still waits for: the ones finished or dropped hold nothing back.
  const planned = new Map(phases.flatMap((p) => p.specs).map((spec) => [planKey(spec.id), spec]));
  plan.phases.forEach((phase, p) =>
    phase.specs.forEach((spec, s) => {
      phases[p]!.specs[s]!.after = spec.after.flatMap((id) => {
        const other = planned.get(planKey(id));
        return other && !['done', 'abandoned'].includes(other.column) ? [other.name] : [];
      });
    }),
  );
  const currentIndex = phases.findIndex((p) => !p.finished);
  const outside = facts
    .filter((f) => !used.has(f.id))
    .map((fact): RoadmapSpec => ({
      id: fact.number,
      name: fact.title,
      column: columnOf('todo', fact),
      notBefore: null,
      due: null,
      after: [],
      tool: null,
      phase: null,
      pono: ponoOf(fact),
    }));
  for (const fact of facts)
    if (fact.state === 'on_staging')
      events.push({
        date: fact.updatedAt.slice(0, 10),
        kind: 'staging',
        title: fact.title,
        phase: null,
        spec: fact.number,
      });
  events.sort((a, b) => a.date.localeCompare(b.date));
  const all = [...phases.flatMap((p) => p.specs), ...outside];
  // The person's word is awaited: a finished pull request first, then a stuck spec, then a proposal.
  const decision =
    (['review', 'stuck', 'validate'] as const)
      .map((gate) => all.find((s) => s.pono?.gate === gate && !startsAlone(s.pono)))
      .find(Boolean) ?? null;
  const current = currentIndex >= 0 ? phases[currentIndex]! : null;
  const ahead = phases.find((p) => p.milestone && p.milestone >= today && !p.finished);
  const milestone = current?.milestone
    ? { date: current.milestone, phase: current.number }
    : ahead
      ? { date: ahead.milestone!, phase: ahead.number }
      : null;
  return {
    phases: phases.map(({ finished, ...phase }, index) => ({
      ...phase,
      status: index === currentIndex ? 'current' : finished ? 'done' : 'planned',
    })),
    current: current?.number ?? null,
    specs: {
      done: phases.reduce((n, p) => n + p.done, 0),
      total: phases.reduce((n, p) => n + p.specs.filter((s) => s.column !== 'abandoned').length, 0),
    },
    outside,
    decision,
    milestone,
    events,
  };
}

/** The words of the calendar file, in the person's language. */
export interface CalendarWords {
  calendar: string;
  milestone: string;
  due: string;
  notBefore: string;
}

const escapeText = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** A line of at most 75 octets, continued on the next lines with one space (RFC 5545, 3.1). */
function fold(line: string): string {
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > (out.length ? 74 : 75)) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join('\r\n ');
}

const compact = (date: string) => date.replace(/-/g, '');
const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * The roadmap as an iCalendar file (C7): milestones, due days and « not before » days, each a whole
 * day. Passages to staging are history, not plans: they stay in Pono.
 */
export function calendarFile(
  project: { slug: string; name: string },
  map: Roadmap,
  words: CalendarWords,
  now: Date,
): string {
  const stamp = `${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pono//Roadmap//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(`${project.name} · ${words.calendar}`)}`,
  ];
  for (const event of map.events) {
    if (event.kind === 'staging') continue;
    const label =
      event.kind === 'milestone'
        ? words.milestone
        : event.kind === 'due'
          ? words.due
          : words.notBefore;
    const id = event.kind === 'milestone' ? `phase-${event.phase}` : `spec-${event.spec}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${project.slug}-${event.kind}-${id}@pono`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(event.date)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(event.date))}`,
      `SUMMARY:${escapeText(`${label} · ${event.title}`)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/**
 * The next spec a routine may prepare (spec 036): the first one to do in the plan's order, not in
 * Pono yet and not before its day.
 */
export function nextReady(
  map: Pick<Roadmap, 'phases'>,
  today: string,
): { id: string; name: string; phase: string } | null {
  for (const phase of map.phases)
    for (const spec of phase.specs)
      if (
        spec.column === 'todo' &&
        !spec.pono &&
        !spec.after.length &&
        (!spec.notBefore || spec.notBefore <= today)
      )
        return { id: spec.id, name: spec.name, phase: phase.title };
  return null;
}
