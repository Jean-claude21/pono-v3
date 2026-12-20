import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { entries, planFiles, readPlan, AGENT_NOTE, PLAN_FILES, planLine } from './index.ts';

const own = readFileSync(new URL('../../.pono/plan.yaml', import.meta.url), 'utf8');

describe('the plan file (014)', () => {
  it("reads Pono's own plan without a problem, phase n of m (C2, C4)", () => {
    const read = readPlan(own);
    expect(read.problems).toEqual([]);
    expect(read.summary!.phases).toBeGreaterThan(4);
    expect(read.summary!.current).not.toBeNull();
    expect(planLine(read.summary!)).toMatch(
      /^Plan: phase \d+ of \d+, « .+ » — \d+\/\d+ specs done/,
    );
  });

  it('says each problem in one sentence (C3)', () => {
    expect(readPlan('version: 1\nproject: x\nphases:\n  - id: a\n   title: b').problems[0]).toMatch(
      /^The YAML cannot be read \(line \d+\): /,
    );
    const shape = readPlan(
      'version: 1\nproject: x\nphases:\n  - id: a\n    specs:\n      - id: 1\n        name: one\n        state: started\n',
    ).problems;
    expect(shape).toHaveLength(2);
    expect(shape.join(' ')).toContain('phase 1, field title');
    expect(shape.join(' ')).toContain('phase 1, spec 1, field state');
    const twice = readPlan(
      'version: 1\nproject: x\nphases:\n  - id: a\n    title: A\n    specs:\n      - { id: 1, name: one, state: done }\n  - id: a\n    title: B\n    specs:\n      - { id: 1, name: again, state: todo }\n',
    ).problems;
    expect(twice).toEqual([
      'The phase id « a » is used twice.',
      'The spec id « 1 » is used twice.',
    ]);
    expect(readPlan('version: 2\nproject: x\n').problems[0]).toContain('field version');
  });

  it('finds the current phase, and says when all are finished (C4)', () => {
    const plan = (phases: string) => readPlan(`version: 1\nproject: x\nphases:\n${phases}`);
    const two = plan(
      '  - id: p0\n    title: Base\n    specs:\n      - { id: "001", name: one, state: done }\n      - { id: "002", name: two, state: abandoned }\n  - id: p1\n    title: Method\n    specs:\n      - { id: "003", name: three, state: done }\n      - { id: "004", name: four, state: todo }\n',
    ).summary!;
    expect(two.current).toMatchObject({ number: 2, id: 'p1', title: 'Method' });
    expect(two.next).toEqual([{ id: '004', name: 'four', state: 'todo' }]);
    expect(two.specs).toEqual({ done: 2, total: 4 });
    const finished = plan(
      '  - id: p0\n    title: Base\n    specs:\n      - { id: "001", name: one, state: done }\n',
    ).summary!;
    expect(finished.current).toBeNull();
    expect(planLine(finished)).toBe('Plan: its one phase is finished.');
    expect(planLine(readPlan('version: 1\nproject: x\nphases: []\n').summary!)).toBe(
      'Plan: no phase yet.',
    );
    // A phase without specs yet is the current one.
    expect(plan('  - id: p0\n    title: Base\n').summary!.current?.number).toBe(1);
  });

  it('reads the five files, a missing one is null (C5)', () => {
    const files = planFiles('staging', {
      [PLAN_FILES.brief]: '# Brief',
      [PLAN_FILES.plan]: 'version: 1\nproject: x\nphases: []\n',
      [PLAN_FILES.decisions]:
        '# Decisions\n\n## D-001 — Postgres (2026-12-20, 001)\ntext\n\n## D-002 — Paid plans\n',
      [PLAN_FILES.learnings]: null,
    });
    expect(files.ref).toBe('staging');
    expect(files.texts.learnings).toBeNull();
    expect(files.texts.agents).toBeNull();
    expect(files.decisions).toEqual(['D-001 — Postgres (2026-12-20, 001)', 'D-002 — Paid plans']);
    expect(files.plan!.problems).toEqual([]);
  });

  it('gives the agent the method for every spec (C8)', () => {
    for (const path of Object.values(PLAN_FILES)) expect(AGENT_NOTE).toContain(path);
    expect(AGENT_NOTE).toContain('mark it done');
    expect(entries('# T\n## a\ntext\n##b\n## c')).toEqual(['a', 'c']);
  });
});
