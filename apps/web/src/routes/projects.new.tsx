import { useEffect, useState, type FormEvent } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { Icon } from '@pono/design';
import type {
  ImportableResponse,
  ProjectLevel,
  ProjectSheetResponse,
  StackResponse,
  ToolsResponse,
} from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { PROJECT_PROBLEM } from '@/projects/labels.ts';
import { Shell } from '@/shell/Shell.tsx';
import { Pane } from '@/shell/Tabs.tsx';
import { DatabaseField, type DatabaseChoice } from '@/tools/DatabaseField.tsx';
import { useStack } from '@/tools/useStack.ts';
import { useTools } from '@/tools/useTools.ts';

export const Route = createFileRoute('/projects/new')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  head: () => ({ meta: [{ title: `${m.projects_new()} · ${m.meta_title()}` }] }),
  component: NewProject,
});

/** The same rule as the server (projects' slugFor): the preview never promises another name. */
function preview(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}

type Mode = 'new' | 'import';
type Repository = ImportableResponse['repositories'][number];

/** Turns an API answer into the project page, or the code of the problem to show. */
async function opened(response: Response | null): Promise<string> {
  if (!response) return 'network';
  if (response.ok) {
    const sheet = (await response.json()) as ProjectSheetResponse;
    window.location.href = `/projects/${sheet.project.slug}`;
    return '';
  }
  const body = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
  return body?.error?.code ?? 'host_failed';
}

function Problem({ code, next }: { code: string; next: string }) {
  return (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      <span>
        {code === 'network'
          ? m.error_network()
          : (PROJECT_PROBLEM[code] ?? PROJECT_PROBLEM.host_failed!)()}
        {code === 'reconnect_required' ? (
          <>
            {' '}
            <a href={`/auth/reconnect?next=${next}`}>{m.project_reconnect()}</a>
          </>
        ) : null}
      </span>
    </p>
  );
}

function NewProject() {
  const { viewer } = Route.useRouteContext();
  const [mode, setMode] = useState<Mode>('new');
  const { tools } = useTools();
  const { stack } = useStack();
  return (
    <Shell
      title={m.projects_new()}
      current="/projects"
      viewer={viewer}
      crumb={{ label: m.nav_projects(), href: '/projects' }}
      tabs={{
        items: [
          { key: 'new', label: m.project_mode_new() },
          { key: 'import', label: m.project_mode_import() },
        ],
        current: mode,
        onSelect: (key) => setMode(key as Mode),
      }}
    >
      <Pane on={mode === 'new'}>
        <CreateForm tools={tools} stack={stack} />
      </Pane>
      {mode === 'import' ? <ImportForm tools={tools} stack={stack} /> : null}
    </Shell>
  );
}

interface Means {
  tools: ToolsResponse | null;
  stack: StackResponse['stack'] | null;
}

/** Where the databases go: the stack's account until the person says otherwise (spec 046). */
function useDatabase(stack: Means['stack']) {
  const [said, setSaid] = useState<DatabaseChoice | null | undefined>(undefined);
  const line = stack?.find((s) => s.category === 'database');
  const own = line?.tool && line.place ? { tool: line.tool, place: line.place } : null;
  return [said === undefined ? own : said, setSaid] as const;
}

/** An existing repository brought into Pono (spec 022): what changes is said before the button. */
function ImportForm({ tools, stack }: Readonly<Means>) {
  const [database, setDatabase] = useDatabase(stack);
  const [repositories, setRepositories] = useState<Repository[] | null>(null);
  const [filter, setFilter] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const response = await fetch('/v1/projects/importable', { credentials: 'same-origin' }).catch(
        () => null,
      );
      if (!live) return;
      if (!response?.ok) {
        setRepositories([]);
        const body = (await response?.json().catch(() => null)) as {
          error?: { code?: string };
        } | null;
        return setProblem(response ? (body?.error?.code ?? 'host_failed') : 'network');
      }
      setRepositories(((await response.json()) as ImportableResponse).repositories);
    })();
    return () => {
      live = false;
    };
  }, []);

  const needle = filter.trim().toLowerCase();
  const shown = (repositories ?? []).filter((r) => r.fullName.toLowerCase().includes(needle));
  const name = chosen?.split('/')[1] ?? '';

  async function bring(event: FormEvent) {
    event.preventDefault();
    if (!chosen) return;
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', '/v1/projects/import', {
      repository: chosen,
      database,
    }).catch(() => null);
    const code = await opened(response);
    if (code) {
      setBusy(false);
      setProblem(code);
    }
  }

  return (
    <form className="box project-form" onSubmit={bring}>
      <div className="box-b agent-form">
        {repositories === null ? (
          <p className="st-note" role="status">
            {m.import_loading()}
          </p>
        ) : repositories.length === 0 && !problem ? (
          <p className="st-note">{m.import_none()}</p>
        ) : repositories.length ? (
          <fieldset className="imp">
            <legend>{m.import_choose()}</legend>
            <input
              className="in-t"
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={m.import_filter()}
              aria-label={m.import_filter()}
              autoComplete="off"
            />
            <div className="imp-list">
              {shown.length ? (
                shown.map((r) => (
                  <label key={r.fullName} className={chosen === r.fullName ? 'imp-r on' : 'imp-r'}>
                    <input
                      type="radio"
                      name="repository"
                      value={r.fullName}
                      checked={chosen === r.fullName}
                      onChange={() => setChosen(r.fullName)}
                    />
                    <span className="imp-t">
                      <b>{r.fullName}</b>
                      <small>{r.private ? m.import_private() : m.import_public()}</small>
                    </span>
                    {r.description ? <span className="imp-d">{r.description}</span> : null}
                  </label>
                ))
              ) : (
                <p className="st-note">{m.import_no_match()}</p>
              )}
            </div>
          </fieldset>
        ) : null}
        <DatabaseField tools={tools} stack={stack} value={database} onChange={setDatabase} />
        <div className="project-plan">
          <p>{m.import_plan_intro()}</p>
          <ul>
            <li>{m.import_plan_branches()}</li>
            <li>{m.import_plan_files()}</li>
            <li>{m.import_plan_ci()}</li>
          </ul>
          <p>{m.import_change_intro()}</p>
          <ul>
            <li>{m.import_change_protection()}</li>
            <li>{m.import_change_databases()}</li>
          </ul>
        </div>
        {problem ? <Problem code={problem} next="/projects/new" /> : null}
        <div className="acts">
          <button type="submit" className="btn pri" disabled={busy || !chosen}>
            {busy
              ? m.project_importing()
              : chosen
                ? m.import_button({ name })
                : m.import_button_none()}
          </button>
          {busy ? null : (
            <a className="btn ghost" href="/projects">
              {m.agents_cancel()}
            </a>
          )}
        </div>
        {busy ? <p className="st-note">{m.project_creating_note()}</p> : null}
      </div>
    </form>
  );
}

/** What version 1 is for (spec 061): how far the plan goes. */
const LEVELS: { id: ProjectLevel; name: () => string; detail: () => string }[] = [
  { id: 'trial', name: m.level_trial, detail: m.level_trial_detail },
  { id: 'launch', name: m.level_launch, detail: m.level_launch_detail },
  { id: 'full', name: m.level_full, detail: m.level_full_detail },
];

function CreateForm({ tools, stack }: Readonly<Means>) {
  const [database, setDatabase] = useDatabase(stack);
  const [name, setName] = useState('');
  const [idea, setIdea] = useState('');
  const [level, setLevel] = useState<ProjectLevel>('launch');
  const [starter, setStarter] = useState<'app' | 'none'>('app');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const slug = preview(name);
  const given = (stack ?? []).filter((s) => s.category !== 'database');
  const ready = given.filter((s) => !s.needs);
  const missing = given.filter((s) => s.needs);
  const names = (list: typeof given) =>
    [...new Set(list.map((s) => tools?.kinds.find((k) => k.id === s.kind)?.name ?? s.kind))].join(
      ', ',
    );

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', '/v1/projects', {
      name,
      idea,
      level,
      starter,
      database,
    }).catch(() => null);
    const code = await opened(response);
    if (code) {
      setBusy(false);
      setProblem(code);
    }
  }

  return (
    <form className="box project-form" onSubmit={create}>
      <div className="box-b agent-form">
        <div className="field">
          <label htmlFor="name">{m.project_name()}</label>
          <input
            id="name"
            className="in-t"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            autoComplete="off"
            required
          />
        </div>
        <div className="field">
          <label htmlFor="idea">{m.project_idea()}</label>
          <textarea
            id="idea"
            className="in-ta"
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            maxLength={500}
          />
        </div>
        <fieldset className="imp">
          <legend>{m.level_choose()}</legend>
          <div className="imp-list">
            {LEVELS.map(({ id, name, detail }) => (
              <label key={id} className={level === id ? 'imp-r on' : 'imp-r'}>
                <input
                  type="radio"
                  name="level"
                  value={id}
                  checked={level === id}
                  onChange={() => setLevel(id)}
                />
                <span className="imp-t">
                  <b>{name()}</b>
                  {id === 'launch' ? <small>{m.starter_recommended()}</small> : null}
                </span>
                <span className="imp-d">{detail()}</span>
              </label>
            ))}
          </div>
          <p className="st-note">{m.level_note()}</p>
        </fieldset>
        <fieldset className="imp">
          <legend>{m.starter_choose()}</legend>
          <div className="imp-list">
            {(['app', 'none'] as const).map((value) => (
              <label key={value} className={starter === value ? 'imp-r on' : 'imp-r'}>
                <input
                  type="radio"
                  name="starter"
                  value={value}
                  checked={starter === value}
                  onChange={() => setStarter(value)}
                />
                <span className="imp-t">
                  <b>{value === 'app' ? m.starter_app() : m.starter_none()}</b>
                  {value === 'app' ? <small>{m.starter_recommended()}</small> : null}
                </span>
                <span className="imp-d">
                  {value === 'app' ? m.starter_app_detail() : m.starter_none_detail()}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <DatabaseField tools={tools} stack={stack} value={database} onChange={setDatabase} />
        <div className="project-plan">
          <p>{m.project_plan_intro()}</p>
          <ul>
            <li>{m.project_plan_repository({ name: slug || '…' })}</li>
            {starter === 'app' ? <li>{m.project_plan_starter()}</li> : null}
            <li>{m.project_plan_branches()}</li>
            <li>{m.project_plan_databases()}</li>
            {ready.length ? <li>{m.stack_new_tools({ names: names(ready) })}</li> : null}
          </ul>
          {missing.length ? (
            <p>
              {m.stack_new_missing({ names: names(missing) })}{' '}
              <a className="lnk" href="/connections?tab=stack">
                {m.stack_open()}
              </a>
            </p>
          ) : null}
        </div>
        {problem ? <Problem code={problem} next="/projects/new" /> : null}
        <div className="acts">
          <button type="submit" className="btn pri" disabled={busy || slug.length < 2}>
            {busy ? m.project_creating() : m.project_create()}
          </button>
          {busy ? null : (
            <a className="btn ghost" href="/projects">
              {m.agents_cancel()}
            </a>
          )}
        </div>
        {busy ? <p className="st-note">{m.project_creating_note()}</p> : null}
      </div>
    </form>
  );
}
