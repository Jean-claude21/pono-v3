import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Icon, type IconName } from '@pono/design';
import type { SkillFile } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { foldersOf, nameProblem } from './draft.ts';
import { pictureFile } from './picture.ts';
import { SkillError } from './SkillText.tsx';

/** The files of a skill by folder, what is said of it, and the way to add one (spec 055). */
export function SkillTree({
  files,
  open,
  onOpen,
  onAdd,
}: Readonly<{
  files: readonly SkillFile[];
  /** The file shown; null for what is said of the skill. */
  open: string | null;
  onOpen: (path: string | null) => void;
  /** Absent for a skill that is only read. */
  onAdd?: (file: SkillFile) => void;
}>) {
  const [adding, setAdding] = useState(false);
  const line = (path: string | null, icon: IconName, label: string) => (
    <li key={path ?? ''}>
      <button
        type="button"
        className={open === path ? 'on' : undefined}
        aria-current={open === path ? 'true' : undefined}
        onClick={() => onOpen(path)}
      >
        <Icon name={icon} />
        <span>{label}</span>
      </button>
    </li>
  );

  return (
    <nav className="skt" aria-label={m.skill_tree()}>
      <div className="skt-h">
        <b>{m.skill_tree_title()}</b>
        {onAdd ? (
          <button
            type="button"
            className="btn ghost"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            <Icon name="i-plus" />
            {m.skill_file_add()}
          </button>
        ) : null}
      </div>
      {adding && onAdd ? (
        <AddFile
          files={files}
          onClose={() => setAdding(false)}
          onAdd={(file) => {
            onAdd(file);
            setAdding(false);
          }}
        />
      ) : null}
      {foldersOf(files).map(({ folder, files: inside }) => (
        <div key={folder}>
          {folder ? (
            <h2>
              <Icon name="i-box" />
              {folder}
            </h2>
          ) : null}
          <ul className={folder ? 'in-dir' : undefined}>
            {inside.map((f) =>
              line(f.path, f.encoding ? 'i-camera' : 'i-list', f.path.split('/').pop()!),
            )}
          </ul>
        </div>
      ))}
      <ul className="skt-a">{line(null, 'i-tag', m.skill_about())}</ul>
    </nav>
  );
}

function AddFile({
  files,
  onAdd,
  onClose,
}: Readonly<{
  files: readonly SkillFile[];
  onAdd: (file: SkillFile) => void;
  onClose: () => void;
}>) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const picture = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('references/');
  const [problem, setProblem] = useState<string | null>(null);

  // Ready to type after the folder.
  useEffect(() => {
    field.current?.focus();
    field.current?.setSelectionRange(99, 99);
  }, []);

  function put(file: SkillFile | null) {
    const code = file ? nameProblem(files, file.path) : 'skill_image';
    if (code || !file) return setProblem(code);
    onAdd(file);
  }
  function create(event: FormEvent) {
    event.preventDefault();
    const path = name.trim();
    // Without an ending, a text the agent reads like the others.
    put({ path: /\.[^/.]+$/.test(path) || path.endsWith('/') ? path : `${path}.md`, content: '' });
  }

  return (
    <form
      className="ska"
      onSubmit={create}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <label htmlFor={id}>{m.skill_file_name()}</label>
      <input
        id={id}
        className="in-t"
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        ref={field}
      />
      <SkillError code={problem} />
      <input
        ref={picture}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = '';
          if (chosen)
            void pictureFile(chosen, name.slice(0, name.lastIndexOf('/') + 1).trim()).then(put);
        }}
      />
      <div className="acts">
        <button type="submit" className="btn pri">
          {m.skill_file_create()}
        </button>
        <button type="button" className="btn" onClick={() => picture.current?.click()}>
          {m.skill_file_picture()}
        </button>
      </div>
    </form>
  );
}
