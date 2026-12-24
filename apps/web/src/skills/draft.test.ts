import type { SkillFile } from '@pono/contracts';
import { describe, expect, it } from 'vitest';
import { fileNamed, foldersOf, nameProblem, renamed, sameFiles, written } from './draft.ts';

const file = (path: string, content = path): SkillFile => ({ path, content });
const files = [file('ref/b.md'), file('SKILL.md'), file('a.md'), file('ref/deep/c.md')];

describe('a skill being changed (055)', () => {
  it('sorts the files by folder, the main one first (C1)', () => {
    expect(foldersOf(files).map((f) => [f.folder, f.files.map((x) => x.path)])).toEqual([
      ['', ['SKILL.md', 'a.md']],
      ['ref', ['ref/b.md']],
      ['ref/deep', ['ref/deep/c.md']],
    ]);
  });

  it('refuses a name taken, a file named as a folder, a path outside (C4)', () => {
    expect(nameProblem(files, 'new/x.md')).toBeNull();
    for (const taken of ['A.md', 'ref', 'a.md/x.md'])
      expect(nameProblem(files, taken)).toBe('skill_twice');
    for (const bad of ['../x.md', '/x.md', 'ref/', ''])
      expect(nameProblem(files, bad)).toBe('skill_path');
  });

  it('knows a change from none, and keeps the line ends (C3)', () => {
    expect(sameFiles(files, [...files].reverse())).toBe(true);
    expect(sameFiles(files, renamed(files, 'a.md', 'z.md'))).toBe(false);
    const windows = [file('w.md', 'a\r\nb')];
    expect(sameFiles(windows, written(windows, 'w.md', 'a\nb'))).toBe(true);
    expect(written(windows, 'w.md', 'a\nc')[0]!.content).toBe('a\r\nc');
  });

  it('finds the file a text names, and nothing outside (C1, C2)', () => {
    const named = (from: string, said: string) => fileNamed(files, from, said)?.path ?? null;
    expect(named('SKILL.md', 'ref/b.md#part')).toBe('ref/b.md');
    expect(named('ref/b.md', '../a.md')).toBe('a.md');
    expect(named('ref/b.md', 'ref/deep/c.md')).toBe('ref/deep/c.md');
    for (const not of ['https://a.example/a.md', 'javascript:a.md', '/a.md', 'z.md', '#a', '%zz'])
      expect(named('SKILL.md', not)).toBeNull();
  });
});
