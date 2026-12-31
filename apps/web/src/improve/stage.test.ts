import { describe, expect, it } from 'vitest';
import type { GoalsResponse } from '@pono/contracts';
import { stageOf } from './stage.ts';

type Goal = GoalsResponse['goals'][number];
const at = (waits: Goal['waits'], state?: string) =>
  stageOf({
    waits,
    attempts: state ? [{ spec: { state } } as Goal['attempts'][number]] : [],
  });

describe('where the loop is (074)', () => {
  it('lights the step that moves, and the word of the person when it waits for it', () => {
    expect(at('next')).toBe('look');
    expect(at('few')).toBe('look');
    expect(at('fault', 'on_staging')).toBe('look');
    expect(at('failure')).toBe('choose');
    expect(at('spec', 'proposed')).toBe('yes');
    expect(at('spec', 'in_progress')).toBe('build');
    expect(at('online', 'on_staging')).toBe('yes');
    expect(at('effect', 'on_staging')).toBe('measure');
    expect(at('choice', 'on_staging')).toBe('yes');
    expect(at('undo', 'on_staging')).toBe('build');
  });
});
