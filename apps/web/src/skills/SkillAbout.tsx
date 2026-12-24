import { useState } from 'react';
import type { ProjectsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { SkillError } from './SkillText.tsx';

/** What a skill is for, where it comes from, where it serves, and the way to remove it. */
export function SkillAbout({
  about,
  source,
  always,
  projects,
  onRemove,
}: Readonly<{
  about: string;
  source: string | null;
  always: boolean;
  projects: ProjectsResponse['projects'];
  /** The code of the problem, or null once removed. Absent for Pono's. */
  onRemove?: () => Promise<string | null>;
}>) {
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setProblem(await onRemove!());
    setBusy(false);
  }

  return (
    <div className="skb-a">
      <p className="msg">{about}</p>
      {source ? <p className="st-note">{m.skill_source({ source })}</p> : null}
      <h2>{m.skill_where()}</h2>
      <p className="st-note">{always ? m.skill_where_always() : m.skill_where_note()}</p>
      {!always && projects.length ? (
        <ul className="sk-pj">
          {projects.map((p) => (
            <li key={p.slug}>
              <a href={`/projects/${p.slug}?tab=tools&view=skills`}>{p.name}</a>
            </li>
          ))}
        </ul>
      ) : null}
      {onRemove ? (
        <>
          <h2>{m.skill_remove_title()}</h2>
          <p className="st-note">{m.skill_remove_note()}</p>
          <SkillError code={problem} />
          <div className="acts">
            {asked ? (
              <>
                <button
                  type="button"
                  className="btn danger"
                  disabled={busy}
                  onClick={() => void remove()}
                >
                  {m.secrets_remove_confirm()}
                </button>
                <button type="button" className="btn ghost" onClick={() => setAsked(false)}>
                  {m.agents_cancel()}
                </button>
              </>
            ) : (
              <button type="button" className="btn" onClick={() => setAsked(true)}>
                {m.secrets_remove()}
              </button>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
