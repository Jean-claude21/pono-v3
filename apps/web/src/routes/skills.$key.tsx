import { useRef, useState } from 'react';
import { createFileRoute, notFound, useBlocker, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type {
  ProjectsResponse,
  SkillFile,
  SkillFilesResponse,
  SkillsResponse,
} from '@pono/contracts';
import { Icon } from '@pono/design';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Shell } from '@/shell/Shell.tsx';
import { MAIN_FILE, renamed, sameFiles, written } from '@/skills/draft.ts';
import { SkillAbout } from '@/skills/SkillAbout.tsx';
import { FileBody, FileHead, type FileMode } from '@/skills/SkillFileView.tsx';
import { SkillError } from '@/skills/SkillText.tsx';
import { SkillTree } from '@/skills/SkillTree.tsx';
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
      own: mine.map(({ key: id, name }) => ({ key: id, name })),
      files: ((await content.json()) as SkillFilesResponse).files,
      projects: projects.ok ? ((await projects.json()) as ProjectsResponse).projects : [],
    };
  });

export const Route = createFileRoute('/skills/$key')({
  // A copy just made opens ready to change.
  validateSearch: (said: Record<string, unknown>): { edit?: true } =>
    said.edit ? { edit: true } : {},
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const found = await readOne({ data: params.key });
    if (!found) throw notFound();
    return found;
  },
  head: () => ({ meta: [{ title: `${m.nav_skills()} · ${m.meta_title()}` }] }),
  component: SkillPage,
});

function SkillPage() {
  const { key } = Route.useParams();
  return <Skill key={key} id={key} />;
}

/**
 * One skill: its files on one side, the open one on the other (spec 055). Pono's is read or copied;
 * the person's changes in a draft, kept as a whole or dropped as a whole.
 */
function Skill({ id }: Readonly<{ id: string }>) {
  const { viewer } = Route.useRouteContext();
  const { pono, mine, own, files: kept, projects } = Route.useLoaderData();
  const { edit } = Route.useSearch();
  const router = useRouter();
  const locale = getLocale();
  const [draft, setDraft] = useState<SkillFile[] | null>(null);
  const [open, setOpen] = useState<string | null>(MAIN_FILE);
  const [mode, setMode] = useState<FileMode>(mine && edit ? 'edit' : 'read');
  const [tree, setTree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const files = draft ?? kept;
  const dirty = draft !== null && !sameFiles(kept, draft);
  const file = open === null ? null : (files.find((f) => f.path === open) ?? files[0]!);
  const gone = useRef(false);
  useBlocker({
    shouldBlockFn: () => dirty && !gone.current && !window.confirm(m.skill_leave()),
    enableBeforeUnload: () => dirty && !gone.current,
  });

  function show(path: string | null) {
    setOpen(path);
    setTree(false);
  }
  function drop() {
    setDraft(null);
    setProblem(null);
  }
  async function save() {
    setBusy(true);
    setProblem(null);
    const { code } = await ask('PUT', `/v1/skills/${id}`, { files });
    if (code === null) {
      await router.invalidate();
      setDraft(null);
    } else setProblem(code);
    setBusy(false);
  }
  async function remove() {
    const { code } = await ask('DELETE', `/v1/skills/${id}`);
    if (code !== null) return code;
    gone.current = true;
    await router.navigate({ to: '/skills', search: { tab: 'mine' } });
    return null;
  }

  const copyName = pono ? m.skill_copy_name({ name: pono.name }) : '';
  const copied = own.find((s) => s.name === copyName);
  async function copy() {
    setBusy(true);
    setProblem(null);
    const { data, code } = copied
      ? { data: { id: copied.key }, code: null }
      : await ask<{ id: string }>('POST', '/v1/skills', {
          files: kept.map((f) =>
            f.path === MAIN_FILE
              ? { ...f, content: f.content.replace(/^name:.*$/m, `name: ${copyName}`) }
              : f,
          ),
        });
    if (code !== null) {
      setProblem(code);
      return setBusy(false);
    }
    await router.navigate({ to: '/skills/$key', params: { key: data.id }, search: { edit: true } });
  }

  return (
    <Shell
      title={pono ? pono.label[locale] : mine!.name}
      current="/skills"
      viewer={viewer}
      crumb={{ label: m.nav_skills(), href: mine ? '/skills?tab=mine' : '/skills' }}
      state={
        <span className="state idle">
          {pono ? m.skill_state_pono() : dirty ? m.skill_state_draft() : m.skill_state_mine()}
        </span>
      }
      full
    >
      <div className={tree ? 'skw tree' : 'skw'}>
        <SkillTree
          files={files}
          open={file?.path ?? null}
          onOpen={show}
          {...(mine
            ? {
                onAdd: (added: SkillFile) => {
                  setDraft([...files, added]);
                  show(added.path);
                  if (!added.encoding) setMode('edit');
                },
              }
            : {})}
        />
        <section className="skv" aria-label={file?.path ?? m.skill_about()}>
          <header>
            <button
              type="button"
              className="btn ghost skb"
              aria-expanded={tree}
              onClick={() => setTree(!tree)}
            >
              <Icon name="i-list" />
              {m.skill_tree_title()}
            </button>
            {file && mine ? (
              <FileHead
                key={file.path}
                file={file}
                files={files}
                mode={mode}
                onMode={setMode}
                onRename={(path) => {
                  setDraft(renamed(files, file.path, path));
                  setOpen(path);
                }}
                onRemove={() => {
                  setDraft(files.filter((f) => f !== file));
                  setOpen(MAIN_FILE);
                }}
              />
            ) : (
              <>
                {file ? <code>{file.path}</code> : <b>{m.skill_about()}</b>}
                <span className="sp" />
                {pono ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    title={m.skill_copy_note()}
                    onClick={() => void copy()}
                  >
                    {copied ? m.skill_copy_open() : m.skill_copy()}
                  </button>
                ) : null}
              </>
            )}
          </header>
          <SkillError code={problem} />
          <div className="skc-b" key={file?.path ?? ''}>
            {file ? (
              <FileBody
                file={file}
                files={files}
                mode={mine ? mode : 'read'}
                onOpen={show}
                onWrite={(text) => setDraft(written(files, file.path, text))}
              />
            ) : (
              <SkillAbout
                about={pono ? pono.about[locale] : mine!.description}
                source={mine?.source ?? null}
                always={pono?.always ?? false}
                projects={projects.filter((p) => p.state === 'ready')}
                {...(mine ? { onRemove: remove } : {})}
              />
            )}
          </div>
          {dirty ? (
            <footer className="sks">
              <span role="status">{m.skill_next_work()}</span>
              <button type="button" className="btn" disabled={busy} onClick={drop}>
                {m.agents_cancel()}
              </button>
              <button type="button" className="btn pri" disabled={busy} onClick={() => void save()}>
                {busy ? m.tool_saving() : m.skill_save()}
              </button>
            </footer>
          ) : null}
        </section>
      </div>
    </Shell>
  );
}
