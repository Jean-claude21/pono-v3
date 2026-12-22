import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { skillCards, skillFiles, skillNames } from './index.ts';

describe('the skills Pono installs (018)', () => {
  it('ships impeccable and frontend-design, each with its licence (C2)', () => {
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

  it('says of each skill its family and its name in both languages (038e, C1)', () => {
    const cards = skillCards();
    expect(cards.map((c) => c.name).sort()).toEqual(skillNames().slice().sort());
    expect(cards.length).toBeGreaterThanOrEqual(14);
    for (const c of cards) {
      expect(c.label.fr && c.label.en && c.about.fr && c.about.en, c.name).toBeTruthy();
      expect(['design', 'safety', 'features', 'ways']).toContain(c.family);
    }
    expect(
      cards
        .filter((c) => c.always)
        .map((c) => c.name)
        .sort(),
    ).toEqual(['no-secrets', 'safe-migrations']);
    // An agent finds a skill by its header: it must be readable YAML (it was not, 018).
    for (const f of skillFiles(skillNames(), '').files.filter((x) =>
      /^\/[^/]+\/SKILL\.md$/.test(x.path),
    )) {
      const header = parse(/^---\n([\s\S]*?)\n---/.exec(f.content)![1]!) as Record<string, string>;
      expect(`/${header.name}/SKILL.md`).toBe(f.path);
      expect(header.description!.length, f.path).toBeGreaterThan(20);
    }
    // The card is for the console: the agent never receives it.
    expect(skillFiles(skillNames(), 'x').files.some((f) => f.path.endsWith('pono.json'))).toBe(
      false,
    );
  });

  it('names no tool of the former version (038e, C10)', () => {
    const all = skillFiles(skillNames(), '')
      .files.map((f) => f.content)
      .join('\n');
    expect(all).not.toMatch(
      /review_design|show_site|save_brief|report_progress|start_worlds|get_skill|deploy_staging/,
    );
  });

  it('never invents a skill it does not have', () => {
    expect(skillFiles(['impeccable', 'nope'], 'x').missing).toEqual(['nope']);
    expect(skillFiles([], 'x').files).toEqual([]);
  });
});
