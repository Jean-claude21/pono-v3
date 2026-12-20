import { describe, expect, it } from 'vitest';
import { skillFiles, skillNames } from './index.ts';

describe('the skills Pono installs (018)', () => {
  it('ships impeccable and frontend-design, each with its licence (C2)', () => {
    expect(skillNames()).toEqual(['frontend-design', 'impeccable']);
    const { files, missing } = skillFiles(['impeccable', 'frontend-design'], '.pono/skills');
    expect(missing).toEqual([]);
    const paths = files.map((f) => f.path);
    expect(paths).toContain('.pono/skills/impeccable/SKILL.md');
    expect(paths).toContain('.pono/skills/impeccable/LICENSE');
    expect(paths).toContain('.pono/skills/impeccable/references/craft-floor.md');
    expect(paths).toContain('.pono/skills/frontend-design/LICENSE.txt');
    const skill = files.find((f) => f.path === '.pono/skills/impeccable/SKILL.md')!.content;
    expect(skill).toContain('Apache-2.0');
    // Adapted to the v3: Pono's look tool, never the v2 tools.
    expect(skill).toContain('`look`');
    expect(files.map((f) => f.content).join('\n')).not.toMatch(/review_design|show_site/);
  });

  it('never invents a skill it does not have', () => {
    expect(skillFiles(['impeccable', 'nope'], 'x').missing).toEqual(['nope']);
    expect(skillFiles([], 'x').files).toEqual([]);
  });
});
