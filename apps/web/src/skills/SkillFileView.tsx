import { useId, useState, type FormEvent } from 'react';
import type { SkillFile } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { MAIN_FILE, nameProblem, pictureAddress } from './draft.ts';
import { SkillMarkdown } from './SkillMarkdown.tsx';
import { SkillError } from './SkillText.tsx';

export type FileMode = 'read' | 'edit';

/** The name of the open file and what can be done with it; its new name is typed in place. */
export function FileHead({
  file,
  files,
  mode,
  onMode,
  onRename,
  onRemove,
}: Readonly<{
  file: SkillFile;
  files: readonly SkillFile[];
  mode: FileMode;
  onMode: (mode: FileMode) => void;
  onRename: (path: string) => void;
  onRemove: () => void;
}>) {
  const id = useId();
  const [name, setName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const kept = file.path === MAIN_FILE;

  function rename(event: FormEvent) {
    event.preventDefault();
    const path = name!.trim();
    if (path === file.path) return setName(null);
    const others = files.filter((f) => f !== file);
    const code =
      nameProblem(others, path) ??
      // A picture under another ending would no longer be read as one.
      (file.encoding && !/\.(png|jpe?g|webp)$/i.test(path) ? 'skill_image' : null);
    if (code) return setProblem(code);
    onRename(path);
  }

  if (name !== null)
    return (
      <form
        className="skn"
        onSubmit={rename}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setName(null);
        }}
      >
        <label htmlFor={id} className="sr">
          {m.skill_file_name()}
        </label>
        <input
          id={id}
          className="in-t"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          autoFocus
        />
        <button type="submit" className="btn pri">
          {m.skill_file_rename()}
        </button>
        <button type="button" className="btn ghost" onClick={() => setName(null)}>
          {m.agents_cancel()}
        </button>
        <SkillError code={problem} />
      </form>
    );

  const stays = kept ? m.skill_file_kept() : undefined;
  return (
    <>
      <code>{file.path}</code>
      <span className="sp" />
      {file.encoding ? null : (
        <div className="seg" role="group" aria-label={m.skill_mode()}>
          {(['read', 'edit'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={k === mode ? 'on' : undefined}
              aria-pressed={k === mode}
              onClick={() => onMode(k)}
            >
              {k === 'read' ? m.skill_mode_read() : m.skill_change()}
            </button>
          ))}
        </div>
      )}
      <span className="skm">
        <button
          type="button"
          className="btn ghost"
          disabled={kept}
          title={stays}
          onClick={() => {
            setProblem(null);
            setName(file.path);
          }}
        >
          {m.skill_file_rename()}
        </button>
        <button
          type="button"
          className="btn ghost"
          disabled={kept}
          title={stays}
          onClick={onRemove}
        >
          {m.skill_file_remove()}
        </button>
      </span>
    </>
  );
}

export function FileBody({
  file,
  files,
  mode,
  onOpen,
  onWrite,
}: Readonly<{
  file: SkillFile;
  files: readonly SkillFile[];
  mode: FileMode;
  onOpen: (path: string) => void;
  onWrite: (text: string) => void;
}>) {
  if (file.encoding) return <img className="skimg" src={pictureAddress(file)} alt={file.path} />;
  if (mode === 'edit')
    return (
      <textarea
        className="ske"
        aria-label={m.skill_file_text({ name: file.path })}
        spellCheck={false}
        // As the field holds it: other line ends would move the caret at every key.
        value={file.content.replaceAll('\r\n', '\n')}
        onChange={(e) => onWrite(e.target.value)}
      />
    );
  if (!file.content.trim()) return <p className="pg-empty">{m.skill_file_empty()}</p>;
  return /\.(md|mdx|markdown)$/i.test(file.path) ? (
    <SkillMarkdown file={file} files={files} onOpen={onOpen} />
  ) : (
    <pre className="skx" tabIndex={0} aria-label={file.path}>
      {file.content}
    </pre>
  );
}
