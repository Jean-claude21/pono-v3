import { describe, expect, it } from 'vitest';
import { stepsOf } from './steps.ts';

const facts = {
  told: true,
  planned: true,
  doing: 0,
  waiting: 0,
  kept: 3,
  finished: true,
  tested: false,
  online: false,
};
const stood = (more: Partial<typeof facts>) =>
  Object.values(stepsOf({ ...facts, ...more })).map((step) => step.is);

describe('where a project stands (054)', () => {
  it('only an idea: the plan comes next', () => {
    const none = { planned: false, kept: 0, finished: false };
    expect(stood(none)).toEqual(['did', 'now', 'todo', 'todo', 'todo']);
    expect(stood({ ...none, told: false })[0]).toBe('todo');
  });
  it('the agent at work, a decision waiting, a plan not finished, everything kept', () => {
    const build = (more: Partial<typeof facts>) => stepsOf({ ...facts, ...more }).build;
    expect(build({ doing: 1, waiting: 1 })).toEqual({ is: 'now', icon: 'i-spark' });
    expect(build({ waiting: 1 })).toEqual({ is: 'now', icon: 'i-eye' });
    expect(build({ finished: false }).is).toBe('now');
    expect(build({}).is).toBe('did');
  });
  it('in test once something can be opened', () => {
    const none = { planned: false, kept: 0, finished: false };
    expect(stood({ ...none, tested: true })[3]).toBe('did');
    expect(stood({ ...none, online: true })[3]).toBe('did');
  });
  it('online only when a version is', () => {
    expect(stood({})[4]).toBe('todo');
    expect(stood({ online: true })).toEqual(['did', 'did', 'did', 'did', 'did']);
  });
});
