import { describe, expect, it } from 'vitest';
import { ROUTINE_TEXT, routineRun, routineSetup, type RoutineProject } from './routine.ts';

const project = (over: Partial<RoutineProject>): RoutineProject => ({
  name: 'Shop',
  slug: 'shop',
  level: 'propose',
  active: null,
  unread: false,
  next: { id: '004', name: 'Prices', phase: 'Site' },
  ...over,
});

describe('the routine of the person’s assistant (036)', () => {
  it('gives the text to paste and suggests no moment (C1)', () => {
    const text = routineSetup();
    expect(text).toContain(ROUTINE_TEXT);
    expect(text).toContain('Ask the person when');
    expect(text).not.toMatch(/night|morning|evening|\d ?(am|pm|:00|h\b)/i);
  });

  it('prepares only what the person’s setting and the queue allow (C1, C4)', () => {
    expect(routineRun([project({})])).toContain('PREPARE plan entry 004 « Prices »');
    for (const [over, reason] of [
      [{ level: 'signal' }, 'review only'],
      [{ active: '003 « Menu »' }, 'spec 003 « Menu » comes first'],
      [{ unread: true, next: null }, 'could not be read'],
      [{ next: null }, 'no spec of the plan is ready'],
    ] as [Partial<RoutineProject>, string][]) {
      const text = routineRun([project(over)]);
      expect(text).toContain(reason);
      expect(text).not.toContain('PREPARE');
    }
  });

  it('with specs to review, prepares only an independent one (038: C8)', () => {
    const text = routineRun([project({ reading: ['002 « Menu »'] })]);
    expect(text).toContain('ONLY IF INDEPENDENT of what is still to review: 002 « Menu »');
    expect(text).toContain('independent: true');
    expect(routineRun([project({ reading: [] })])).not.toContain('INDEPENDENT');
  });
});
