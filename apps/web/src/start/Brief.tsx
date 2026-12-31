import { useState } from 'react';
import type { ObjectiveSheet } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import type { DatabaseChoice } from '@/tools/DatabaseField.tsx';
import { OWN, readDraft, type Draft } from './draft.ts';
import { Problem, type Means } from './opened.tsx';
import { Settings } from './Settings.tsx';

const KIND = {
  figure: m.start_goal_figure,
  feedback: m.start_goal_feedback,
  fault: m.start_goal_fault,
} as const;

/** What Pono understood, every part of it changeable, before anything is created (C2, C4, C6). */
export function Brief({
  draft,
  sheet,
  lang,
  tools,
  stack,
  slug,
  database,
  onDatabase,
  onChange,
  onAsk,
  busy,
  problem,
  onCreate,
}: Readonly<
  Means & {
    draft: Draft;
    sheet: ObjectiveSheet;
    lang: 'fr' | 'en';
    slug: string;
    database: DatabaseChoice | null;
    onDatabase: (database: DatabaseChoice | null) => void;
    onChange: (draft: Draft) => void;
    onAsk: () => void;
    busy: boolean;
    problem: string | null;
    onCreate: () => void;
  }
>) {
  const read = readDraft(draft, sheet, lang);
  const [more, setMore] = useState('');
  const [other, setOther] = useState<string | null>(null);
  const set = (part: Partial<Draft>) => onChange({ ...draft, ...part });
  const linked = (category: string) => {
    const line = stack?.find((s) => s.category === category && !s.needs);
    return line ? (tools?.kinds.find((k) => k.id === line.kind)?.name ?? line.kind) : null;
  };
  const possible = (category: string) =>
    (tools?.kinds ?? [])
      .filter((k) => k.categories.some((c) => c === category))
      .slice(0, 3)
      .map((k) => k.name)
      .join(', ');
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        onCreate();
      }}
    >
      <section className="box" aria-labelledby="brief-h">
        <header className="box-h">
          <h2 id="brief-h" tabIndex={-1}>
            {m.start_brief()}
          </h2>
          <span className="sp" />
          <span className="st-note">{m.start_brief_note()}</span>
        </header>
        <div className="box-b flush brief">
          <section aria-labelledby="b-build">
            <h3 id="b-build">{m.start_build()}</h3>
            <div className="body">
              <p>{sheet.build[lang]}.</p>
              <ul className="crit">
                {sheet.questions.map((q, i) => {
                  const said = draft.answers[i];
                  if (!said || q.id === 'success') return null;
                  return (
                    <li key={q.id}>
                      <span>
                        <span className="by">{q.ask[lang]}</span>
                        <br />
                        {'text' in said ? said.text : q.options[said.option]?.label[lang]}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="field">
                <label htmlFor="name">{m.project_name()}</label>
                <input
                  id="name"
                  className="in-t"
                  value={read.name}
                  maxLength={60}
                  autoComplete="off"
                  onChange={(e) => set({ name: e.target.value })}
                  required
                />
              </div>
            </div>
          </section>
          <section aria-labelledby="b-goal">
            <h3 id="b-goal">{m.start_goal()}</h3>
            <div className="body">
              <div className="opt" role="radiogroup" aria-labelledby="b-goal">
                {read.goals.map((goal, i) => (
                  <label key={goal.id}>
                    <input
                      type="radio"
                      name="goal"
                      checked={!read.own && read.goal.id === goal.id}
                      onChange={() => set({ goal: goal.id, target: null, dropped: [] })}
                    />
                    <b>{goal.name[lang]}</b>
                    <small>
                      {KIND[goal.kind]()}
                      {i ? '' : ` · ${m.starter_recommended()}`}
                    </small>
                  </label>
                ))}
                <label>
                  <input
                    type="radio"
                    name="goal"
                    checked={read.own}
                    onChange={() => set({ goal: OWN })}
                  />
                  <b>{m.start_goal_own()}</b>
                  <small>{m.start_goal_own_note()}</small>
                </label>
              </div>
              {read.own ? (
                <div className="field">
                  <label htmlFor="wish">{m.start_wish()}</label>
                  <input
                    id="wish"
                    className="in-t"
                    value={read.wish}
                    maxLength={300}
                    autoComplete="off"
                    onChange={(e) => set({ wish: e.target.value })}
                    required
                  />
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="target">
                    {read.goal.better === 'up'
                      ? m.start_target_up({ days: String(read.goal.days) })
                      : m.start_target_down({ days: String(read.goal.days) })}
                  </label>
                  <input
                    id="target"
                    className="in-t num"
                    inputMode="decimal"
                    pattern="[0-9]+([.,][0-9]+)?"
                    title={m.start_target_hint()}
                    value={read.target}
                    maxLength={8}
                    autoComplete="off"
                    onChange={(e) => set({ target: e.target.value })}
                    required
                  />
                </div>
              )}
              <p className="st-note">{m.start_goal_note()}</p>
            </div>
          </section>
          <section aria-labelledby="b-guard">
            <h3 id="b-guard">{m.start_guards()}</h3>
            <div className="body">
              {read.guards.length ? (
                <ul className="crit">
                  {read.guards.map((guard) => (
                    <li key={guard.id}>
                      <span>{guard.says[lang]}</span>
                      <button
                        type="button"
                        className="btn ghost"
                        aria-label={m.start_remove_named({ name: guard.says[lang] })}
                        onClick={() => set({ dropped: [...draft.dropped, guard.id] })}
                      >
                        {m.start_remove()}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{m.start_guards_none()}</p>
              )}
              {draft.dropped.length ? (
                <button type="button" className="btn" onClick={() => set({ dropped: [] })}>
                  {m.start_guards_back()}
                </button>
              ) : null}
            </div>
          </section>
          <section aria-labelledby="b-tools">
            <h3 id="b-tools">{m.start_tools()}</h3>
            <div className="body">
              <ul className="crit">
                <li>
                  <span>
                    <b>{m.start_tool_count()}</b> · {m.start_tool_count_self()}
                  </span>
                </li>
                {read.tools.map((tool) => {
                  const mine = draft.prefer[tool.id] ?? '';
                  const has = linked(tool.category);
                  return (
                    <li key={tool.id}>
                      <span>
                        <b>{tool.for[lang]}</b> ·{' '}
                        {mine && other !== tool.id
                          ? m.start_tool_mine({ name: mine })
                          : has
                            ? m.start_tool_linked({ name: has })
                            : m.start_tool_later({
                                names: possible(tool.category) || '…',
                                when: tool.when[lang],
                              })}
                      </span>
                      <button
                        type="button"
                        className="btn ghost"
                        aria-expanded={other === tool.id}
                        aria-label={m.start_tool_other_named({ name: tool.for[lang] })}
                        onClick={() => setOther(other === tool.id ? null : tool.id)}
                      >
                        {other === tool.id ? m.start_tool_keep() : m.start_tool_other()}
                      </button>
                      {other === tool.id ? (
                        <input
                          className="in-t wide"
                          value={mine}
                          maxLength={120}
                          autoFocus
                          aria-label={m.start_tool_which({ name: tool.for[lang] })}
                          placeholder={m.start_tool_which({ name: tool.for[lang] })}
                          onChange={(e) =>
                            set({ prefer: { ...draft.prefer, [tool.id]: e.target.value } })
                          }
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <p className="st-note">{m.start_tools_note()}</p>
            </div>
          </section>
          <section aria-labelledby="b-done">
            <h3 id="b-done">{m.start_done()}</h3>
            <div className="body">
              <ul className="crit">
                {read.criteria.map((criterion, i) => (
                  <li key={`${String(i)}${criterion.text}`}>
                    <span>
                      {criterion.text}{' '}
                      <span className="by">
                        {criterion.mine ? m.start_by_you() : m.start_by_pono()}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn ghost"
                      aria-label={m.start_remove_named({ name: criterion.text })}
                      onClick={() => set({ criteria: read.criteria.filter((_, j) => j !== i) })}
                    >
                      {m.start_remove()}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="sayf">
                <input
                  className="in-t"
                  value={more}
                  maxLength={300}
                  autoComplete="off"
                  aria-label={m.start_add_label()}
                  placeholder={m.start_add_label()}
                  onChange={(e) => setMore(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter adds the line; it does not create the project.
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    add();
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={more.trim().length < 3}
                  onClick={add}
                >
                  {m.start_add()}
                </button>
              </div>
            </div>
          </section>
          <section aria-labelledby="b-set">
            <h3 id="b-set">{m.start_settings()}</h3>
            <details className="body">
              <summary>{m.start_settings_note()}</summary>
              <div className="agent-form">
                <Settings
                  tools={tools}
                  stack={stack}
                  slug={slug}
                  level={draft.level}
                  onLevel={(level) => set({ level })}
                  starter={draft.starter}
                  onStarter={(starter) => set({ starter })}
                  database={database}
                  onDatabase={onDatabase}
                />
              </div>
            </details>
          </section>
        </div>
      </section>
      {problem ? <Problem code={problem} next="/projects/new" /> : null}
      <div className="acts">
        <button
          type="submit"
          className="btn pri"
          disabled={busy || slug.length < 2 || (read.own && !read.wish.trim())}
        >
          {busy ? m.project_creating() : m.start_create()}
        </button>
        {busy ? null : (
          <button type="button" className="btn ghost" onClick={onAsk}>
            {m.start_ask_again()}
          </button>
        )}
      </div>
      <p className="st-note" role="status">
        {busy
          ? m.project_creating_note()
          : slug.length < 2
            ? m.start_name_missing()
            : m.start_create_note()}
      </p>
    </form>
  );

  function add() {
    const text = more.trim();
    if (text.length < 3) return;
    set({ criteria: [...read.criteria, { text, mine: true }] });
    setMore('');
  }
}
