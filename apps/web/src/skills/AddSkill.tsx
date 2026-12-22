import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { SkillReading, SkillSearchResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { SkillError, SkillText } from './SkillText.tsx';
import { ask } from './useSkills.ts';

type Source = Record<string, unknown>;
type Asked = { source: Source; reading: SkillReading; left: string[] };

/** The server refuses more, once the pictures are left out. */
const UPLOAD_MAX = 12_000_000;
const NOISE = /(^|\/)(\.git|__MACOSX|node_modules|\.DS_Store|Thumbs\.db)(\/|$)/;

/** Four ways in, one way through: read it whole, then add it (spec 038e). */
export function AddSkill({ onAdded }: Readonly<{ onAdded: (key: string) => void }>) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ at: string; code: string } | null>(null);

  async function read(at: string, source: Source, left: string[] = []) {
    setBusy(at);
    setProblem(null);
    const { data, code } = await ask<SkillReading>('POST', '/v1/skills/read', source);
    setBusy(null);
    if (code !== null) return setProblem({ at, code });
    setAsked({ source, reading: data, left });
  }
  const fail = (at: string, code: string) => setProblem({ at, code });
  const ways = {
    read,
    busy,
    fail,
    code: (at: string) => (problem?.at === at ? problem.code : null),
  };

  // Hidden, not removed: what was typed is still there on the way back.
  return (
    <>
      {asked ? (
        <Reading
          key={asked.reading.skill?.name ?? 'choice'}
          asked={asked}
          busy={busy !== null}
          problem={problem?.at === 'choice' ? problem.code : null}
          onChoose={(folder) => void read('choice', { ...asked.source, folder }, asked.left)}
          onClose={() => {
            setProblem(null);
            setAsked(null);
          }}
          onAdded={onAdded}
        />
      ) : null}
      <div className="g-2" hidden={asked !== null}>
        <FromRepository {...ways} />
        <FromDirectory {...ways} />
        <FromComputer {...ways} />
        <Written {...ways} />
      </div>
    </>
  );
}

interface Way {
  read: (at: string, source: Source, left?: string[]) => Promise<void>;
  busy: string | null;
  code: (at: string) => string | null;
  fail: (at: string, code: string) => void;
}

function FromRepository({ read, busy, code }: Readonly<Way>) {
  const id = useId();
  const [address, setAddress] = useState('');
  return (
    <section className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.skill_from_repository()}</h2>
      </header>
      <form
        className="box-b agent-form"
        onSubmit={(e) => {
          e.preventDefault();
          void read('repository', { from: 'repository', address });
        }}
      >
        <div className="field">
          <label htmlFor={id}>{m.skill_repository_label()}</label>
          <input
            id={id}
            className="in-t"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={m.skill_repository_placeholder()}
            spellCheck={false}
            autoComplete="off"
            required
          />
        </div>
        <p className="st-note">{m.skill_repository_note()}</p>
        <SkillError code={code('repository')} />
        <div className="acts">
          <button type="submit" className="btn" disabled={busy !== null || !address.trim()}>
            {busy === 'repository' ? m.skill_reading() : m.skill_read()}
          </button>
        </div>
      </form>
    </section>
  );
}

function FromDirectory({ read, busy, code, fail }: Readonly<Way>) {
  const id = useId();
  const [words, setWords] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<SkillSearchResponse['found'] | null>(null);
  const count = new Intl.NumberFormat(getLocale());

  async function search(event: FormEvent) {
    event.preventDefault();
    setSearching(true);
    const { data, code: refused } = await ask<SkillSearchResponse>(
      'GET',
      `/v1/skills/search?q=${encodeURIComponent(words.trim())}`,
    );
    setSearching(false);
    setFound(data?.found ?? null);
    fail('directory', refused ?? '');
  }

  return (
    <section className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.skill_from_directory()}</h2>
      </header>
      <div className="box-b otl-b">
        <form className="agent-form" onSubmit={(e) => void search(e)}>
          <div className="field">
            <label htmlFor={id}>{m.skill_search_label()}</label>
            <input
              id={id}
              className="in-t"
              value={words}
              onChange={(e) => setWords(e.target.value)}
              placeholder={m.skill_search_placeholder()}
              minLength={2}
              maxLength={100}
              required
            />
          </div>
          <p className="st-note">
            {m.skill_search_note()}{' '}
            <a href="https://skills.sh" target="_blank" rel="noreferrer">
              {m.skill_directory_name()}
            </a>
          </p>
          <div className="acts">
            <button type="submit" className="btn" disabled={searching || words.trim().length < 2}>
              {searching ? m.skill_searching() : m.skill_search()}
            </button>
          </div>
        </form>
        <SkillError code={code('directory') || null} />
        <div role="status">
          {found && !found.length ? <p className="st-note">{m.skill_search_none()}</p> : null}
        </div>
        {found?.length ? (
          <ul className="otl">
            {found.map((s) => {
              const at = `${s.repository}/${s.skill}`;
              return (
                <li key={at} className="otl-r is-plain">
                  <span className="otl-t">
                    <b>{s.skill}</b>
                    <small>
                      {s.repository}
                      {' · '}
                      {m.skill_installs({ count: count.format(s.installs) })}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy !== null}
                    aria-label={m.skill_read_named({ name: s.skill })}
                    onClick={() =>
                      void read(at, {
                        from: 'repository',
                        address: s.repository,
                        folder: s.skill,
                      })
                    }
                  >
                    {busy === at ? m.skill_reading() : m.skill_read()}
                  </button>
                  {code(at) ? (
                    <div className="otl-m">
                      <SkillError code={code(at)} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function FromComputer({ read, busy, code, fail }: Readonly<Way>) {
  const id = useId();
  const folder = useRef<HTMLInputElement>(null);
  const zip = useRef<HTMLInputElement>(null);

  async function sendFolder(list: File[]) {
    const wanted = list.filter((f) => !NOISE.test(f.webkitRelativePath));
    if (wanted.reduce((sum, f) => sum + f.size, 0) > UPLOAD_MAX)
      return fail('computer', 'skill_too_large');
    const files: { path: string; content: string }[] = [];
    const left: string[] = [];
    for (const file of wanted) {
      const path = file.webkitRelativePath;
      const bytes = new Uint8Array(await file.arrayBuffer());
      try {
        if (bytes.includes(0)) throw new Error('not text');
        files.push({ path, content: new TextDecoder('utf-8', { fatal: true }).decode(bytes) });
      } catch {
        left.push(path.slice(path.indexOf('/') + 1));
      }
    }
    const label = wanted[0]?.webkitRelativePath.split('/')[0] ?? '';
    await read('computer', { from: 'files', files, label }, left);
  }

  async function sendZip(file: File) {
    if (file.size > UPLOAD_MAX) return fail('computer', 'skill_too_large');
    const address = await new Promise<string>((done, wrong) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result));
      reader.onerror = () => wrong(reader.error);
      reader.readAsDataURL(file);
    }).catch(() => '');
    await read('computer', {
      from: 'zip',
      data: address.slice(address.indexOf(',') + 1),
      label: file.name,
    });
  }

  return (
    <section className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.skill_from_computer()}</h2>
      </header>
      <div className="box-b agent-form">
        <p className="st-note">{m.skill_computer_note()}</p>
        <input
          ref={folder}
          type="file"
          hidden
          multiple
          {...{ webkitdirectory: '' }}
          onChange={(e) => {
            const list = [...(e.target.files ?? [])];
            e.target.value = '';
            if (list.length) void sendFolder(list);
          }}
        />
        <input
          ref={zip}
          type="file"
          hidden
          accept=".zip,.skill,application/zip"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void sendZip(file);
            e.target.value = '';
          }}
        />
        <SkillError code={code('computer')} />
        <div className="acts">
          <button
            type="button"
            className="btn"
            disabled={busy !== null}
            onClick={() => folder.current?.click()}
          >
            {busy === 'computer' ? m.skill_reading() : m.skill_choose_folder()}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy !== null}
            onClick={() => zip.current?.click()}
          >
            {m.skill_choose_zip()}
          </button>
        </div>
      </div>
    </section>
  );
}

function Written({ read, busy, code }: Readonly<Way>) {
  const id = useId();
  const [said, setSaid] = useState({ name: '', description: '', body: '' });
  const field = (key: keyof typeof said) => ({
    id: `${id}-${key}`,
    value: said[key],
    onChange: (e: { target: { value: string } }) => setSaid({ ...said, [key]: e.target.value }),
    required: true,
  });
  return (
    <section className="box" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <h2 id={`${id}-h`}>{m.skill_from_text()}</h2>
      </header>
      <form
        className="box-b agent-form"
        onSubmit={(e) => {
          e.preventDefault();
          void read('text', { from: 'text', ...said });
        }}
      >
        <div className="field">
          <label htmlFor={`${id}-name`}>{m.skill_name_label()}</label>
          <input
            className="in-t"
            {...field('name')}
            placeholder={m.skill_name_placeholder()}
            maxLength={64}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-description`}>{m.skill_when_label()}</label>
          <input
            className="in-t"
            {...field('description')}
            placeholder={m.skill_when_placeholder()}
            maxLength={1024}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-body`}>{m.skill_body_label()}</label>
          <textarea
            className="in-ta"
            rows={6}
            {...field('body')}
            placeholder={m.skill_body_placeholder()}
          />
        </div>
        <SkillError code={code('text')} />
        <div className="acts">
          <button type="submit" className="btn" disabled={busy !== null}>
            {busy === 'text' ? m.skill_reading() : m.skill_reread()}
          </button>
        </div>
      </form>
    </section>
  );
}

/** The skill before it is kept, or the ones to choose from. */
function Reading({
  asked,
  busy,
  problem,
  onChoose,
  onClose,
  onAdded,
}: Readonly<{
  asked: Asked;
  busy: boolean;
  problem: string | null;
  onChoose: (folder: string) => void;
  onClose: () => void;
  onAdded: (key: string) => void;
}>) {
  const title = useRef<HTMLHeadingElement>(null);
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => title.current?.focus(), []);
  const { choices, skill } = asked.reading;
  const left = [...(skill?.left ?? []), ...asked.left];

  async function add() {
    setSaving(true);
    setRefused(null);
    const { data, code } = await ask<{ id: string }>('POST', '/v1/skills', {
      files: skill!.files,
      source: skill!.source ?? undefined,
    });
    setSaving(false);
    if (code !== null) return setRefused(code);
    onAdded(data.id);
  }

  return (
    <section className="box skr" aria-labelledby="skill-reading">
      <header className="box-h">
        <h2 id="skill-reading" ref={title} tabIndex={-1}>
          {skill ? skill.name : m.skill_which()}
        </h2>
      </header>
      <div className="box-b otl-b">
        {skill ? (
          <>
            <p className="msg">{skill.description}</p>
            <p className="st-note">
              {skill.source ? `${m.skill_source({ source: skill.source })} ` : ''}
              {m.skill_warning()}
            </p>
            <SkillText files={skill.files} />
            {left.length ? (
              <p className="st-note">{m.skill_left({ files: left.join(', ') })}</p>
            ) : null}
          </>
        ) : (
          <ul className="otl">
            {choices.map((choice) => (
              <li key={choice.folder} className="otl-r is-plain">
                <span className="otl-t">
                  <b>{choice.name}</b>
                  <small>{choice.folder}</small>
                </span>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  aria-label={m.skill_read_named({ name: choice.name })}
                  onClick={() => onChoose(choice.folder)}
                >
                  {m.skill_read()}
                </button>
              </li>
            ))}
          </ul>
        )}
        <SkillError code={refused ?? problem} />
        <div className="acts">
          {skill ? (
            <button type="button" className="btn pri" disabled={saving} onClick={() => void add()}>
              {saving ? m.tool_saving() : m.skill_add()}
            </button>
          ) : null}
          <button type="button" className="btn ghost" onClick={onClose}>
            {m.agents_cancel()}
          </button>
        </div>
      </div>
    </section>
  );
}
