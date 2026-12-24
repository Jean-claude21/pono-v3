import { useEffect, useState, type FormEvent } from 'react';
import { createFileRoute, notFound, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon } from '@pono/design';
import type { SharedProjectResponse, SharedRoadmapResponse, SharedSpec } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import { Helping, HelpWorks } from '@/members/Helping.tsx';
import { memberProblem, ROLE_LABEL, YOUR_ROLE, sharedNote } from '@/members/labels.ts';
import * as m from '@/paraglide/messages.js';
import { PhasesView, StatusLine } from '@/roadmap/Views.tsx';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';
import { SPEC_STATE_LABEL, specStateClass } from '@/specs/labels.ts';
import { send } from '@/tools/useTools.ts';

const loadShared = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/shared/${encodeURIComponent(id)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`shared: ${response.status}`);
    return (await response.json()) as SharedProjectResponse;
  });

export const Route = createFileRoute('/shared/$project')({
  validateSearch: pageSearch,
  beforeLoad: ({ context, params }) => ({
    viewer: requireMember(context.viewer, `/shared/${params.project}`),
  }),
  loader: async ({ params }) => {
    const read = await loadShared({ data: params.project });
    if (!read) throw notFound();
    return read;
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.project.name ?? m.nav_projects()} · ${m.meta_title()}` }],
  }),
  component: Shared,
});

/** A project someone else shares with the person (spec 039): what it is, never how it is run. */
function Shared() {
  const { viewer } = Route.useRouteContext();
  const { project, sites, specs, help } = Route.useLoaderData();
  const at = usePageSearch(Route.useSearch());
  const home = `/shared/${project.id}`;
  const items: PageTab[] = [
    { key: 'specs', label: m.specs_title() },
    { key: 'plan', label: m.tab_plan() },
    ...(help ? [{ key: 'works', label: m.works_title() }] : []),
  ];
  const tab = tabOf(at.tab, items);
  return (
    <Shell
      title={project.name}
      current="/projects"
      viewer={viewer}
      crumb={{ label: m.nav_projects(), href: '/projects' }}
      state={<span className="state idle">{ROLE_LABEL[project.role]()}</span>}
      tabs={{ items, current: tab, onSelect: (key) => at.go({ tab: key }) }}
    >
      <Pane on={tab === 'specs'}>
        <div className="g-main">
          <div className="g-col">
            {specs.length ? (
              <ul className="projects works is-shared">
                {specs.map((spec) => (
                  <li key={spec.id}>
                    <a href={`${home}/specs/${spec.id}`}>
                      <span className="projects-name">
                        <span className="mono spec-no">{spec.number}</span> {spec.title}
                      </span>
                      <span className={specStateClass(spec.state)}>
                        <i aria-hidden="true" />
                        {SPEC_STATE_LABEL[spec.state]()}
                      </span>
                      {sharedNote(spec, project.owner) ? (
                        <span className="projects-idea">{sharedNote(spec, project.owner)}</span>
                      ) : null}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="box pg-empty">{m.shared_no_spec()}</p>
            )}
          </div>
          <div className="stack">
            {help ? <Helping id={project.id} owner={project.owner} help={help} /> : null}
            {project.role === 'contributor' ? <Propose home={home} owner={project.owner} /> : null}
            <About project={project} sites={sites} />
          </div>
        </div>
      </Pane>
      <Pane on={tab === 'plan'}>
        <Plan id={project.id} home={home} on={tab === 'plan'} />
      </Pane>
      {help ? (
        <Pane on={tab === 'works'}>
          <HelpWorks id={project.id} on={tab === 'works'} />
        </Pane>
      ) : null}
    </Shell>
  );
}

function Plan({ id, home, on }: Readonly<{ id: string; home: string; on: boolean }>) {
  const [read, setRead] = useState<SharedRoadmapResponse | 'failed' | null>(null);
  useEffect(() => {
    if (!on || (read && read !== 'failed')) return;
    void fetch(`/v1/shared/${id}/roadmap`, { credentials: 'same-origin' })
      .then(async (r) => (r.ok ? ((await r.json()) as SharedRoadmapResponse) : 'failed'))
      .catch(() => 'failed' as const)
      .then((value) => setRead(value as SharedRoadmapResponse | 'failed'));
    // Read when the tab opens: reading the repository never slows the page.
  }, [on, id]);
  if (!read) return <p className="rm-note">{m.roadmap_loading()}</p>;
  if (read === 'failed' || !read.readable)
    return <p className="rm-empty">{m.roadmap_unreadable()}</p>;
  if (!read.roadmap) return <p className="rm-empty">{m.shared_no_plan()}</p>;
  return (
    <>
      <div className="rm-bar">
        <StatusLine map={read.roadmap} />
      </div>
      <div className="rm-view">
        <PhasesView home={home} map={read.roadmap} />
      </div>
    </>
  );
}

function Propose({ home, owner }: Readonly<{ home: string; owner: string }>) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<SharedSpec | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function propose(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1${home}/specs`, { request: text }).catch(
      () => null,
    );
    const body = (await response?.json().catch(() => null)) as
      (SharedSpec & { error?: { code?: string } }) | null;
    setBusy(false);
    if (!response?.ok || !body?.id) return setProblem(body?.error?.code ?? 'failed');
    setText('');
    setSent(body);
    await router.invalidate();
  }

  return (
    <section className="box" aria-labelledby="propose-h">
      <header className="box-h">
        <h2 id="propose-h">{m.shared_propose()}</h2>
      </header>
      <form className="box-b works-form" onSubmit={(e) => void propose(e)}>
        <div className="field">
          <label htmlFor="propose-text">{m.shared_propose_label()}</label>
          <textarea
            id="propose-text"
            className="in-ta"
            rows={3}
            maxLength={8000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-describedby="propose-hint"
            required
          />
        </div>
        <div className="works-go">
          <span className="sp" />
          <button type="submit" className="btn pri" disabled={busy || text.trim().length < 3}>
            {busy ? m.shared_proposing() : m.request_send()}
          </button>
        </div>
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{memberProblem(problem)}</span>
          </p>
        ) : null}
        {sent ? (
          <p className="st-note" role="status">
            {m.request_sent()}{' '}
            <a className="lnk" href={`${home}/specs/${sent.id}`}>
              {sent.number} {sent.title}
            </a>
          </p>
        ) : null}
        <p id="propose-hint" className="st-note">
          {m.shared_propose_hint({ owner })}
        </p>
      </form>
    </section>
  );
}

const SITE = { production: m.handover_site_production, staging: m.handover_site_staging };
const host = (address: string) => (URL.canParse(address) ? new URL(address).host : address);

function About({ project, sites }: Readonly<Pick<SharedProjectResponse, 'project' | 'sites'>>) {
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function leave() {
    setBusy(true);
    const code = await send('POST', `/v1/shared/${project.id}/leave`);
    if (!code) {
      window.location.href = '/projects';
      return;
    }
    setBusy(false);
    setProblem(code);
  }

  return (
    <section className="box" aria-labelledby="about-h">
      <header className="box-h">
        <h2 id="about-h">{m.shared_by({ owner: project.owner })}</h2>
      </header>
      <div className="box-b stack">
        {project.idea ? <p className="msg">{project.idea}</p> : null}
        <p className="st-note">{YOUR_ROLE[project.role]()}</p>
      </div>
      {sites.length ? (
        <ul className="box-b otl">
          {sites.map((s) => (
            <li key={s.stage} className="otl-r is-plain">
              <span className="otl-t">
                <b>{SITE[s.stage]()}</b>
                <small>
                  <a className="lnk" href={s.address} target="_blank" rel="noreferrer">
                    {host(s.address)}
                  </a>
                </small>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="box-b stack" hidden={project.role === 'operator'}>
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{memberProblem(problem)}</span>
          </p>
        ) : null}
        {leaving ? (
          <>
            <p className="msg">{m.shared_leave_note({ owner: project.owner })}</p>
            <div className="acts">
              <button
                type="button"
                className="btn danger"
                autoFocus
                disabled={busy}
                onClick={() => void leave()}
              >
                {m.shared_leave_confirm()}
              </button>
              <button type="button" className="btn ghost" onClick={() => setLeaving(false)}>
                {m.agents_cancel()}
              </button>
            </div>
          </>
        ) : (
          <div className="acts">
            <button type="button" className="btn ghost" onClick={() => setLeaving(true)}>
              {m.shared_leave()}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
