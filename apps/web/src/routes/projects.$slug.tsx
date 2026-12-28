import { useEffect, useState } from 'react';
import { createFileRoute, notFound, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type {
  ProjectSheetResponse,
  SandboxResponse,
  SpecListResponse,
  WorkListResponse,
} from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { FactoryPane } from '@/factory/FactoryPane.tsx';
import { HelpCard } from '@/members/HelpCard.tsx';
import { PeopleCard } from '@/members/PeopleCard.tsx';
import * as m from '@/paraglide/messages.js';
import { AutonomyCard } from '@/projects/AutonomyCard.tsx';
import { DeleteCard } from '@/projects/DeleteCard.tsx';
import { FailedCard } from '@/projects/FailedCard.tsx';
import { HandoverCard } from '@/projects/HandoverCard.tsx';
import { STATE_LABEL, stateClass } from '@/projects/labels.ts';
import { Overview } from '@/projects/Overview.tsx';
import { OwnsCard } from '@/projects/OwnsCard.tsx';
import { PhotosCard } from '@/projects/PhotosCard.tsx';
import { IncludedCard } from '@/included/IncludedAgent.tsx';
import { AgentSignIn } from '@/projects/AgentSignIn.tsx';
import { SandboxCard } from '@/projects/SandboxCard.tsx';
import { SecretsCard } from '@/projects/SecretsCard.tsx';
import { StepsCard } from '@/projects/StepsCard.tsx';
import { FIGURES, ImprovePane } from '@/improve/ImprovePane.tsx';
import { PlanPane } from '@/roadmap/PlanPane.tsx';
import { PublishPane } from '@/releases/PublishPane.tsx';
import { useReleases } from '@/releases/useReleases.ts';
import { useRoadmap } from '@/roadmap/useRoadmap.ts';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, Views, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';
import { needsPerson } from '@/specs/labels.ts';
import type { RequestDraft } from '@/specs/RequestBox.tsx';
import { isBoard, SpecsPane } from '@/specs/SpecsPane.tsx';
import { ProjectSkills } from '@/skills/ProjectSkills.tsx';
import { ProjectMap } from '@/tools/ProjectMap.tsx';
import { ProjectTools } from '@/tools/ProjectTools.tsx';
import { WakeUps } from '@/tools/WakeUps.tsx';

const loadSheet = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`project: ${response.status}`);
    return (await response.json()) as ProjectSheetResponse;
  });

/** The project's sandbox; `null` when this server cannot open sandboxes. */
const loadSandbox = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}/sandbox`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (!response.ok) return null;
    return (await response.json()) as SandboxResponse;
  });

/** The project's works and the agents this person can launch; `null` when unavailable. */
const loadWorks = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}/works`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (!response.ok) return null;
    return (await response.json()) as WorkListResponse;
  });

/** The project's specs and the agents this person can launch; `null` when unavailable. */
const loadSpecs = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(async ({ data: slug }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/projects/${encodeURIComponent(slug)}/specs`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (!response.ok) return null;
    return (await response.json()) as SpecListResponse;
  });

export const Route = createFileRoute('/projects/$slug')({
  validateSearch: pageSearch,
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const sheet = await loadSheet({ data: params.slug });
    if (!sheet) throw notFound();
    const ready = sheet.project.state === 'ready';
    const [sandbox, works, specs] = ready
      ? await Promise.all([
          loadSandbox({ data: params.slug }),
          loadWorks({ data: params.slug }),
          loadSpecs({ data: params.slug }),
        ])
      : [null, null, null];
    return { ...sheet, sandbox, works, specs };
  },
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.project.name ?? m.nav_projects()} · ${m.meta_title()}` }],
  }),
  component: ProjectSheet,
});

/** Addresses written in chats and e-mails before the tabs (spec 038b). */
const ANCHOR: Record<string, { tab: string; view?: string }> = {
  '#secrets': { tab: 'tools', view: 'secrets' },
  '#photos': { tab: 'tools', view: 'photos' },
  '#skills': { tab: 'tools', view: 'skills' },
  '#tools': { tab: 'tools', view: 'tools' },
  // Moved out of « Publish » (spec 054).
  '#goals': { tab: 'improve' },
  '#loops': { tab: 'improve' },
  '#measures': { tab: 'improve', view: FIGURES },
  // Moved out of the settings (spec 056).
  '#checks': { tab: 'factory' },
};

function ProjectSheet() {
  const { viewer } = Route.useRouteContext();
  const { project, steps, sandbox, works, specs } = Route.useLoaderData();
  const at = usePageSearch(Route.useSearch());
  const router = useRouter();
  const ready = project.state === 'ready';
  const slug = project.slug;
  const read = useRoadmap(slug, ready);
  const releases = useReleases(slug, ready, at.tab === 'publish' || at.tab === 'improve');
  const [draft, setDraft] = useState<RequestDraft>({ text: '', agent: null, sent: [] });
  // Choosing an e-mail account changes the application's keys: their list is read again.
  const [keysRead, setKeysRead] = useState(0);
  // Taking the databases changes the account the project uses.
  const [toolsRead, setToolsRead] = useState(0);
  useEffect(() => {
    const target = ANCHOR[window.location.hash];
    if (ready && target) at.go(target, true);
    else if (ready && at.tab === 'plan' && at.view === 'board')
      at.go({ tab: 'specs', view: 'board' }, true);
    // Once, on arrival: the anchor is an address, not a state.
  }, []);

  const repository = steps.find((s) => s.step === 'repository')!;
  const remove = (
    <DeleteCard
      slug={slug}
      name={project.name}
      repository={repository.done ? repository.externalId : null}
      imported={project.origin === 'imported'}
      ready={ready}
    />
  );
  const frame = {
    title: project.name,
    current: '/projects',
    viewer,
    crumb: { label: m.nav_projects(), href: '/projects' },
    state: (
      <span className={stateClass(project.state)}>
        <i aria-hidden="true" />
        {STATE_LABEL[project.state]()}
      </span>
    ),
  };

  // Being created, or stopped on the way: what happened, and nothing else to choose.
  if (!ready)
    return (
      <Shell {...frame}>
        {project.idea ? <p className="msg">{project.idea}</p> : null}
        <FailedCard project={project} />
        <div className="g-2">
          <StepsCard project={project} steps={steps} />
          <OwnsCard project={project} steps={steps} />
          {project.state === 'creating' ? null : remove}
        </div>
      </Shell>
    );

  const items: PageTab[] = [
    { key: 'overview', label: m.tab_overview() },
    { key: 'plan', label: m.tab_plan() },
    {
      key: 'specs',
      label: m.specs_title(),
      count: specs?.specs.filter(needsPerson).length ?? 0,
      todo: true,
    },
    { key: 'publish', label: m.tab_publish() },
    { key: 'improve', label: m.tab_improve() },
    { key: 'factory', label: m.tab_factory() },
    { key: 'tools', label: m.tab_tools() },
    { key: 'settings', label: m.tab_settings() },
  ];
  const tab = tabOf(at.tab, items);
  const setView = (view: string) => at.go({ tab, view }, true);
  const board = tab === 'specs' && isBoard(at.view);
  const tools: PageTab[] = [
    { key: 'tools', label: m.connections_tools() },
    { key: 'wakes', label: m.wakes_title() },
    { key: 'map', label: m.tools_map() },
    { key: 'skills', label: m.nav_skills() },
    { key: 'owns', label: m.tools_owns() },
    { key: 'photos', label: m.photos_title() },
    { key: 'secrets', label: m.tools_keys() },
  ];
  const tool = tabOf(tab === 'tools' ? at.view : undefined, tools);
  const unavailable = <p className="box pg-empty">{m.error_network()}</p>;

  return (
    <Shell
      {...frame}
      tabs={{ items, current: tab, onSelect: (key) => at.go({ tab: key }) }}
      full={board && specs !== null}
    >
      <Pane on={tab === 'overview'}>
        {specs ? (
          <Overview
            project={project}
            list={specs}
            read={read}
            draft={draft}
            onDraft={setDraft}
            test={releases.read?.address ?? null}
            live={releases.live}
          />
        ) : (
          unavailable
        )}
      </Pane>
      <Pane on={tab === 'plan'}>
        <PlanPane
          slug={slug}
          read={read}
          view={tab === 'plan' ? at.view : undefined}
          onView={(view) =>
            // One board per project: the plan's joins the specs (spec 053).
            view === 'board' ? at.go({ tab: 'specs', view }) : setView(view)
          }
        />
      </Pane>
      <Pane on={tab === 'specs'}>
        {specs ? (
          <SpecsPane
            project={project}
            read={read}
            on={board}
            list={specs}
            works={works}
            view={tab === 'specs' ? at.view : undefined}
            onView={setView}
            draft={draft}
            onDraft={setDraft}
          />
        ) : (
          unavailable
        )}
      </Pane>
      <Pane on={tab === 'publish'}>
        <PublishPane slug={slug} name={project.name} releases={releases} />
      </Pane>
      <Pane on={tab === 'improve'}>
        <ImprovePane
          slug={slug}
          on={tab === 'improve'}
          view={tab === 'improve' ? at.view : undefined}
          onView={(view) => at.go({ tab, ...(view ? { view } : {}) })}
          releases={releases}
        />
      </Pane>
      <Pane on={tab === 'factory'}>
        <FactoryPane
          slug={slug}
          on={tab === 'factory'}
          station={tab === 'factory' ? at.view : undefined}
          onStation={(view) => at.go({ tab, ...(view ? { view } : {}) }, true)}
          agents={specs?.agents ?? []}
          onAgents={() => void router.invalidate()}
        />
      </Pane>
      <Pane on={tab === 'tools'}>
        <Views label={m.tab_tools()} items={tools} current={tool} onSelect={setView} />
        <Pane on={tool === 'tools'}>
          <ProjectTools
            key={toolsRead}
            slug={slug}
            repository={repository}
            onChanged={() => {
              setKeysRead((n) => n + 1);
              void releases.load();
            }}
          />
        </Pane>
        <Pane on={tool === 'wakes'}>
          <WakeUps slug={slug} on={tab === 'tools' && tool === 'wakes'} />
        </Pane>
        <Pane on={tool === 'map'}>
          <ProjectMap slug={slug} on={tab === 'tools' && tool === 'map'} />
        </Pane>
        <Pane on={tool === 'skills'}>
          <ProjectSkills slug={slug} />
        </Pane>
        <Pane on={tool === 'owns'}>
          <div className="g-2">
            <AgentSignIn slug={slug} on={tab === 'tools' && tool === 'owns'} />
            <IncludedCard on={tab === 'tools' && tool === 'owns'} />
            <OwnsCard project={project} steps={steps} />
            <SandboxCard slug={slug} initial={sandbox} />
          </div>
        </Pane>
        <Pane on={tool === 'photos'}>
          <PhotosCard slug={slug} />
        </Pane>
        <Pane on={tool === 'secrets'}>
          <SecretsCard key={keysRead} slug={slug} />
        </Pane>
      </Pane>
      <Pane on={tab === 'settings'}>
        <div className="g-main">
          <div className="stack">
            <PeopleCard slug={slug} />
            <AutonomyCard slug={slug} on={tab === 'settings'} />
            <HandoverCard
              slug={slug}
              name={project.name}
              onTaken={() => setToolsRead((n) => n + 1)}
            />
          </div>
          <div className="stack">
            <StepsCard project={project} steps={steps} />
            <HelpCard slug={slug} />
            {remove}
          </div>
        </div>
      </Pane>
    </Shell>
  );
}
