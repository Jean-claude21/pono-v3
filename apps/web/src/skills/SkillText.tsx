import { Icon } from '@pono/design';
import type { SkillFilesResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { pictureAddress } from './draft.ts';
import { skillProblem } from './useSkills.ts';

const linesOf = (count: number) =>
  count > 1 ? m.skill_lines({ count: String(count) }) : m.skill_line();

/** Every file of a skill, whole: the first one open, the others one press away. */
export function SkillText({ files }: Readonly<{ files: SkillFilesResponse['files'] }>) {
  return (
    <div className="skf">
      {files.map((file, i) => (
        <details key={file.path} open={i === 0}>
          <summary>
            <b>{file.path}</b>
            {file.encoding ? null : (
              <small>{linesOf(file.content.trimEnd().split('\n').length)}</small>
            )}
          </summary>
          {file.encoding ? (
            <img src={pictureAddress(file)} alt={file.path} />
          ) : (
            // Focusable: a long text scrolls with the keyboard too.
            <pre tabIndex={0} aria-label={file.path}>
              {file.content}
            </pre>
          )}
        </details>
      ))}
    </div>
  );
}

export function SkillError({ code }: Readonly<{ code: string | null }>) {
  return code ? (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      <span>{skillProblem(code)}</span>
    </p>
  ) : null;
}
