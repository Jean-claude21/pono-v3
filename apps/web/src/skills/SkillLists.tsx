import type { ReactNode } from 'react';
import { SKILL_FAMILIES, type SkillsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { FAMILY_LABEL } from './useSkills.ts';

const pageOf = (key: string) => `/skills/${encodeURIComponent(key)}`;

export interface Line {
  key: string;
  name: string;
  about: string;
  files: number;
  always?: boolean;
}

export const mineLines = (skills: SkillsResponse): Line[] =>
  skills.mine.map((s) => ({ key: s.key, name: s.name, about: s.description, files: s.files }));

/** One box of skills: what each is for, and what can be done with it here. */
export function SkillBox({
  id,
  title,
  lines,
  linked = false,
  end,
}: Readonly<{
  id: string;
  title: string;
  lines: Line[];
  /** Its name opens it, where the end of the line does something else. */
  linked?: boolean;
  end: (line: Line) => ReactNode;
}>) {
  return (
    <section className="box" aria-labelledby={id}>
      <header className="box-h">
        <h2 id={id}>{title}</h2>
      </header>
      <ul className="box-b otl">
        {lines.map((line) => (
          <li key={line.key} className="otl-r is-plain">
            <span className="otl-t">
              <b>{linked ? <a href={pageOf(line.key)}>{line.name}</a> : line.name}</b>
              <small>{line.about}</small>
              {line.files > 1 ? (
                <small>{m.skill_files_count({ count: String(line.files) })}</small>
              ) : null}
            </span>
            {end(line)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Pono's skills, one box per family. */
export function PonoSkills({
  id,
  skills,
  linked = false,
  end,
}: Readonly<{
  id: string;
  skills: SkillsResponse;
  linked?: boolean;
  end: (line: Line) => ReactNode;
}>) {
  const locale = getLocale();
  return SKILL_FAMILIES.map((family) => (
    <SkillBox
      key={family}
      id={`${id}-${family}`}
      title={FAMILY_LABEL[family]()}
      lines={skills.pono
        .filter((s) => s.family === family)
        .map((s) => ({
          key: s.key,
          name: s.label[locale],
          about: s.about[locale],
          files: s.files,
          always: s.always,
        }))}
      linked={linked}
      end={end}
    />
  ));
}

export function ReadLink({ line }: Readonly<{ line: Line }>) {
  return (
    <a className="btn" href={pageOf(line.key)} aria-label={m.skill_read_named({ name: line.name })}>
      {m.skill_read()}
    </a>
  );
}
