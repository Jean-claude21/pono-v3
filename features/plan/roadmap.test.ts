import { describe, expect, it } from 'vitest';
import { calendarFile, nextReady, readPlan, roadmap, type SpecFact } from './index.ts';

const PLAN = `version: 1
project: pressing
phases:
  - id: p1
    title: Parcours complet simple
    exit: Un vêtement va du dépôt au retrait, payé, sans papier.
    milestone: 2027-01-08
    specs:
      - { id: "001", name: Saisir un dépôt, state: done }
      - { id: "002", name: Ticket et étiquette, state: done }
      - { id: "003", name: États de la commande, state: in_progress }
      - { id: "004", name: Encaisser en espèces, state: todo, due: 2026-12-20 }
      - { id: p1.5, name: SMS « c'est prêt », state: todo, not_before: 2026-12-28 }
      - { id: p1.6, name: Ancienne idée, state: abandoned }
  - id: p2
    title: En service au comptoir
    milestone: 2027-02-05
    specs:
      - { id: p2.1, name: Impression, state: todo }
  - id: p3
    title: Plus de cahier
`;

const fact = (number: string, over: Partial<SpecFact> = {}): SpecFact => ({
  id: `id-${number}`,
  number,
  title: `Spec ${number}`,
  state: 'on_staging',
  gate: null,
  prNumber: Number(number),
  prUrl: `https://example.test/pull/${Number(number)}`,
  updatedAt: '2026-12-09T10:00:00.000Z',
  ...over,
});

const FACTS = [
  fact('001'),
  fact('002', { updatedAt: '2026-12-10T10:00:00.000Z' }),
  fact('3', { state: 'in_progress' }),
  fact('004', { state: 'to_review', gate: 'review' }),
  fact('007', { state: 'proposed', gate: 'validate', title: 'Hors plan' }),
];

describe('the roadmap (016)', () => {
  it('checks the dates of the plan, one sentence each, without hiding the plan (C1)', () => {
    const read = readPlan(
      PLAN.replace('2027-02-05', '2027-02-30').replace('due: 2026-12-20', 'due: demain'),
    );
    expect(read.plan).not.toBeNull();
    expect(read.problems).toEqual([
      'phase 1, spec 4, field due: « demain » is not a day written YYYY-MM-DD.',
      'phase 2, field milestone: « 2027-02-30 » is not a day written YYYY-MM-DD.',
    ]);
    const map = roadmap(read.plan!, [], '2026-12-12');
    expect(map.phases[1]!.milestone).toBeNull();
    expect(map.phases[0]!.specs[3]!.due).toBeNull();
    expect(readPlan(PLAN).problems).toEqual([]);
  });

  it('gives a routine the first spec to do, after its day, not in Pono yet (036: C2)', () => {
    const plan = readPlan(PLAN).plan!;
    const next = (facts: SpecFact[], today: string) =>
      nextReady(roadmap(plan, facts, today), today)?.id ?? null;
    expect(next([], '2026-12-12')).toBe('004');
    expect(next([fact('4')], '2026-12-12')).toBe('p2.1');
    expect(next([fact('4')], '2026-12-28')).toBe('p1.5');
    expect(next([fact('4', { state: 'abandoned' })], '2026-12-12')).toBe('p2.1');
    expect(nextReady({ phases: [] }, '2026-12-12')).toBeNull();
  });

  it('says what a spec waits for and the tool it needs, and prepares none too early (075: C10)', () => {
    const text = PLAN.replace(
      'Encaisser en espèces, state: todo',
      'Encaisser en espèces, state: todo, after: ["1", 3], tool: Une caisse',
    );
    const read = readPlan(text);
    expect(read.problems).toEqual([]);
    const at = (facts: SpecFact[]) => roadmap(read.plan!, facts, '2026-12-12');
    expect(at([]).phases[0]!.specs[3]).toMatchObject({
      after: ['États de la commande'],
      tool: 'Une caisse',
    });
    expect(at([]).phases[0]!.specs[0]).toMatchObject({ after: [], tool: null });
    expect(nextReady(at([]), '2026-12-12')?.id).toBe('p2.1');
    // Once finished, it holds nothing back.
    expect(nextReady(at([fact('3')]), '2026-12-12')?.id).toBe('004');
    expect(readPlan(text.replace('["1", 3]', '["99", "004"]')).problems).toEqual([
      'The spec « 004 » waits after « 99 », which is no other spec of the plan.',
      'The spec « 004 » waits after « 004 », which is no other spec of the plan.',
    ]);
  });

  it('a proposal Pono starts by itself is no decision; a held one is (035)', () => {
    const plan = readPlan(PLAN).plan!;
    const of = (at: string | null, held: 'budget' | null) =>
      roadmap(
        plan,
        [fact('004', { state: 'proposed', gate: 'validate', autostart: { at, held } })],
        '2026-12-12',
      );
    const planned = of('2026-12-13T20:00:00.000Z', null);
    expect(planned.phases[0]!.specs[3]!.column).toBe('todo');
    expect(planned.decision).toBeNull();
    const held = of(null, 'budget');
    expect(held.phases[0]!.specs[3]!.column).toBe('decide');
    expect(held.decision?.id).toBe('004');
  });

  it('joins the plan to Pono by number, phases, columns, decision, events (C2)', () => {
    const map = roadmap(readPlan(PLAN).plan!, FACTS, '2026-12-12');
    expect(map.phases.map((p) => p.status)).toEqual(['current', 'planned', 'planned']);
    expect(map.current).toBe(1);
    expect(map.phases[0]!.specs.map((s) => s.column)).toEqual([
      'done',
      'done',
      'doing',
      'decide',
      'todo',
      'abandoned',
    ]);
    // « 3 » in Pono is « 003 » in the plan.
    expect(map.phases[0]!.specs[2]!.pono?.id).toBe('id-3');
    expect(map.specs).toEqual({ done: 2, total: 6 });
    expect(map.outside.map((s) => [s.id, s.column])).toEqual([['007', 'decide']]);
    // A finished pull request comes before a proposal.
    expect(map.decision?.id).toBe('004');
    expect(map.milestone).toEqual({ date: '2027-01-08', phase: 1 });
    expect(map.events.map((e) => `${e.date} ${e.kind}`)).toEqual([
      '2026-12-09 staging',
      '2026-12-10 staging',
      '2026-12-20 due',
      '2026-12-28 not_before',
      '2027-01-08 milestone',
      '2027-02-05 milestone',
    ]);
  });

  it('moves to the next phase when every spec is done or abandoned; a phase without specs waits', () => {
    const plan = readPlan(PLAN).plan!;
    for (const spec of plan.phases[0]!.specs) if (spec.state !== 'abandoned') spec.state = 'done';
    const map = roadmap(plan, [], '2026-12-12');
    expect(map.phases.map((p) => p.status)).toEqual(['done', 'current', 'planned']);
    expect(map.milestone).toEqual({ date: '2027-02-05', phase: 2 });
    plan.phases[1]!.specs[0]!.state = 'done';
    expect(roadmap(plan, [], '2026-12-12').current).toBe(3);
    expect(roadmap(readPlan('version: 1\nproject: x\n').plan!, [], '2026-12-12')).toMatchObject({
      phases: [],
      current: null,
      decision: null,
      milestone: null,
    });
  });

  it('writes a valid calendar file: whole days, escaped, folded, no staging (C7)', () => {
    const map = roadmap(readPlan(PLAN).plan!, FACTS, '2026-12-12');
    const ics = calendarFile(
      { slug: 'pressing', name: 'Pressing, lumière' },
      map,
      {
        calendar: 'Feuille de route',
        milestone: 'Jalon',
        due: 'Au plus tard',
        notBefore: 'À partir de',
      },
      new Date('2026-12-20T08:30:00Z'),
    );
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(4);
    expect(ics).toContain('X-WR-CALNAME:Pressing\\, lumière · Feuille de route');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270108\r\nDTEND;VALUE=DATE:20270109');
    expect(ics).toContain('UID:pressing-milestone-phase-1@pono');
    expect(ics).toContain('SUMMARY:Au plus tard · Encaisser en espèces');
    expect(ics).toContain('DTSTAMP:20261220T083000Z');
    expect(ics).not.toContain('Spec 001');
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const long = calendarFile(
      { slug: 'x', name: 'x' },
      {
        ...map,
        events: [{ date: '2027-01-01', kind: 'due', title: 'é'.repeat(80), phase: 1, spec: '1' }],
      },
      { calendar: 'c', milestone: 'm', due: 'd', notBefore: 'n' },
      new Date(),
    );
    const summary = long.split('\r\n').filter((l) => l.startsWith('SUMMARY') || l.startsWith(' '));
    expect(summary.length).toBeGreaterThan(1);
    expect(summary.map((l, i) => (i ? l.slice(1) : l)).join('')).toBe(
      `SUMMARY:d · ${'é'.repeat(80)}`,
    );
  });
});
