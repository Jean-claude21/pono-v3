import { useId, useState, type FormEvent } from 'react';
import { createFileRoute, notFound, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { ProjectsResponse, SkillFilesResponse, SkillsResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Shell } from '@/shell/Shell.tsx';
import { SkillError, SkillText } from '@/skills/SkillText.tsx';
import { ask } from '@/skills/useSkills.ts';

const readOne = createServerFn({ method: 'GET' })
  .validator((key: string) => key)
  .handler(async ({ data: key }) => {
    const headers = { cookie: getRequestHeader('cookie') ?? '' };
    const api = process.env.PONO_API_URL ?? 'http://127.0.0.1:8787';
    const [skills, content, projects] = await Promise.all([
      fetch(`${api}/v1/skills`, { headers }),
      fetch(`${api}/v1/skills/${encodeURIComponent(key)}`, { headers }),
      fetch(`${api}/v1/projects`, { headers }),
    ]);
    if (content.status === 404) return null;
    if (!skills.ok || !content.ok) throw new Error(`skill: ${skills.status} ${content.status}`);
    const { pono, mine } = (await skills.json()) as SkillsResponse;
    return {
      pono: pono.find((s) => s.key === key) ?? null,
      mine: mine.find((s) => s.key === key) ?? null,
      files: ((await content.json()) as SkillFilesResponse).files,
      projects: projects.ok ? ((await projects.json()) as ProjectsResponse).projects : [],
    };
  });

export const Route = createFileRoute('/skills/$key')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const found = await readOne({ data: params.key });
    if (!found) throw notFound();
    return found;
  },
  head: () => ({ meta: [{ title: `${m.nav_skills()} · ${m.meta_title()}` }] }),
  component: SkillPage,
});

/** One skill, whole: Pono's is read or copied, the person's is changed or removed (C1, C8). */
function SkillPage() {
  const { viewer } = Route.useRouteContext();
  const { pono, mine, files, projects } = Route.useLoaderData();
  const { key } = Route.useParams();
  const router = useRouter();
  const locale = getLocale();
  const [mode, setMode] = useState<'read' | 'change' | 'remove'>('read');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = projects.filter((p) => p.state === 'ready');

  async function remove() {
    setBusy(true);
    const { code } = await ask('DELETE', `/v1/skills/${key}`);
    setBusy(false);
    if (code !== null) return setProblem(code);
    await router.navigate({ to: '/skills', search: { tab: 'mine' } });
  }

  return (
    <Shell
      title={pono ? pono.label[locale] : mine!.name}
      current="/skills"
      viewer={viewer}
      crumb={{ label: m.nav_skills(), href: mine ? '/skills?tab=mine' : '/skills' }}
    >
      <p className="msg">{pono ? pono.about[locale] : mine!.description}</p>
      {mine?.source ? <p className="st-note">{m.skill_source({ source: mine.source })}</p> : null}
      {mode === 'change' ? (
        <Editor
          key={key}
          files={files}
          copy={pono?.name ?? null}
          skill={mine ? key : null}
          onClose={() => setMode('read')}
          onSaved={async (saved) => {
            if (saved === key) await router.invalidate();
            else await router.navigate({ to: '/skills/$key', params: { key: saved } });
            setMode('read');
          }}
        />
      ) : (
        <div className="g-main">
          <div className="stack">
            <section className="box" aria-labelledby="skill-files">
              <header className="box-h">
                <h2 id="skill-files">{m.skill_files()}</h2>
              </header>
              <div className="box-b">
                <SkillText files={files} />
              </div>
            </section>
            {mode === 'remove' ? <p className="otl-w">{m.skill_remove_note()}</p> : null}
            <SkillError code={problem} />
            <div className="acts">
              {mode === 'remove' ? (
                <>
                  <button
                    type="button"
                    className="btn danger"
                    disabled={busy}
                    onClick={() => void remove()}
                  >
                    {m.secrets_remove_confirm()}
                  </button>
                  <button type="button" className="btn ghost" onClick={() => setMode('read')}>
                    {m.agents_cancel()}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn" onClick={() => setMode('change')}>
                    {pono ? m.skill_copy() : m.skill_change()}
                  </button>
                  {mine ? (
                    <button type="button" className="btn ghost" onClick={() => setMode('remove')}>
                      {m.secrets_remove()}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
          <section className="box" aria-labelledby="skill-where">
            <header className="box-h">
              <h2 id="skill-where">{m.skill_where()}</h2>
            </header>
            <div className="box-b otl-b">
              <p className="st-note">
                {pono?.always ? m.skill_where_always() : m.skill_where_note()}
              </p>
              {!pono?.always && ready.length ? (
                <ul className="sk-pj">
                  {ready.map((p) => (
                    <li key={p.slug}>
                      <a href={`/projects/${p.slug}?tab=tools&view=skills`}>{p.name}</a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>
        </div>
      )}
    </Shell>
  );
}

/** Changes the main file; the others stay as they are. A copy of Pono's takes its own name. */
function Editor({
  files,
  copy,
  skill,
  onClose,
  onSaved,
}: Readonly<{
  files: SkillFilesResponse['files'];
  copy: string | null;
  skill: string | null;
  onClose: () => void;
  onSaved: (key: string) => Promise<void>;
}>) {
  const id = useId();
  const [text, setText] = useState(() =>
    copy
      ? files[0]!.content.replace(/^name:.*$/m, `name: ${m.skill_copy_name({ name: copy })}`)
      : files[0]!.content,
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const { data, code } = await ask<{ id: string }>(
      skill ? 'PUT' : 'POST',
      skill ? `/v1/skills/${skill}` : '/v1/skills',
      { files: [{ path: 'SKILL.md', content: text }, ...files.slice(1)] },
    );
    setBusy(false);
    if (code !== null) return setProblem(code);
    await onSaved(data.id);
  }

  return (
    <section className="box">
      <form className="box-b agent-form sk-ed" onSubmit={(e) => void save(e)}>
        <div className="field">
          <label htmlFor={id}>{m.skill_edit_label()}</label>
          <textarea
            id={id}
            className="in-ta mono"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            required
          />
        </div>
        <p className="st-note">{copy ? m.skill_copy_note() : m.skill_edit_note()}</p>
        <SkillError code={problem} />
        <div className="acts">
          <button type="submit" className="btn pri" disabled={busy}>
            {busy ? m.tool_saving() : m.skill_save()}
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            {m.agents_cancel()}
          </button>
        </div>
      </form>
    </section>
  );
}
