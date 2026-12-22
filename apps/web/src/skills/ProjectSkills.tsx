import { useCallback, useEffect, useState } from 'react';
import type { ProjectSkillsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { mineLines, PonoSkills, SkillBox, type Line } from './SkillLists.tsx';
import { SkillError } from './SkillText.tsx';
import { ask, useSkills } from './useSkills.ts';

/** Which skills the agent follows in this project: the method proposes, the person decides. */
export function ProjectSkills({ slug }: Readonly<{ slug: string }>) {
  const { skills, failed } = useSkills();
  const [state, setState] = useState<ProjectSkillsResponse['skills'] | null>(null);
  const [broken, setBroken] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const base = `/v1/projects/${slug}/skills`;
  const load = useCallback(async () => {
    const { data } = await ask<ProjectSkillsResponse>('GET', base);
    setBroken(!data);
    if (data) setState(data.skills);
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);

  if (!skills || !state)
    return (
      <p className="box pg-empty" role="status">
        {failed || broken ? m.error_network() : m.skills_loading()}
      </p>
    );

  async function turn(key: string, on: boolean) {
    setSaving(key);
    setProblem(null);
    const { code } = await ask('PUT', `${base}/${encodeURIComponent(key)}`, { on });
    if (code !== null) setProblem(code);
    await load();
    setSaving(null);
  }

  const end = (line: Line) => {
    const now = state.find((s) => s.key === line.key);
    if (now?.why === 'always') return <span className="st-note">{m.skill_always()}</span>;
    return (
      <label className="sk-on">
        {now?.why === 'method' ? <small>{m.skill_by_method()}</small> : null}
        <input
          type="checkbox"
          checked={now?.on ?? false}
          // Never disabled while saving: the keyboard keeps its place.
          aria-busy={saving === line.key}
          aria-label={m.skill_turn_on({ name: line.name })}
          onChange={(e) => (saving ? undefined : void turn(line.key, e.target.checked))}
        />
      </label>
    );
  };
  const mine = mineLines(skills);

  return (
    <>
      <p className="msg">{m.project_skills_intro()}</p>
      <SkillError code={problem} />
      <div className="g-2">
        {mine.length ? (
          <SkillBox
            id="project-skills-mine"
            title={m.skills_mine()}
            lines={mine}
            linked
            end={end}
          />
        ) : null}
        <PonoSkills id="project-skills" skills={skills} linked end={end} />
      </div>
      <p className="st-note">
        {m.project_skills_next()} <a href="/skills?tab=add">{m.skill_add_one()}</a>
      </p>
    </>
  );
}
