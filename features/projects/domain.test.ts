import { describe, expect, it } from 'vitest';
import { databaseName, nextStep, slugFor, startingFiles, STEPS } from './domain.ts';

describe('projects domain', () => {
  it('turns a name into a short address (C1)', () => {
    expect(slugFor('Café des Arts')).toBe('cafe-des-arts');
    expect(slugFor('  Mon App!! 2 ')).toBe('mon-app-2');
    expect(slugFor('---')).toBeNull();
    expect(slugFor('a'.repeat(60))!.length).toBe(40);
    expect(slugFor(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39));
  });

  it('runs the steps in order and skips finished ones (C3)', () => {
    expect(nextStep(new Set())).toBe('repository');
    expect(nextStep(new Set(['repository', 'seed']))).toBe('ci');
    expect(nextStep(new Set(['repository', 'seed', 'ci']))).toBe('staging_branch');
    expect(nextStep(new Set(STEPS))).toBeNull();
  });

  it('names databases per project and kind', () => {
    expect(databaseName('shop', '1234567890', 'production')).toBe('pono-shop-123456');
    expect(databaseName('shop', '1234567890', 'staging')).toBe('pono-shop-123456-staging');
  });

  it('starts the repository with its brief, an empty roadmap and the plan files (014 C1)', () => {
    const files = startingFiles({ name: 'Shop "One"', idea: 'Sell shoes' });
    expect(files.map((f) => f.path)).toEqual([
      'README.md',
      'brief.md',
      '.pono/plan.yaml',
      'DECISIONS.md',
      'LEARNINGS.md',
      'AGENTS.md',
      '.gitignore',
    ]);
    expect(files[5]!.content).toContain('# Working on Shop "One"');
    expect(files[5]!.content).toContain('Never change the CI workflow files');
    expect(files[2]!.content).toContain('project: "Shop \\"One\\""');
    expect(files[1]!.content).toContain('Sell shoes');
  });
});
