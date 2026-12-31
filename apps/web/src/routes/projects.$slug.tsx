import { useEffect, useState } from 'react';
import { createFileRoute, notFound, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { Icon } from '@pono/design';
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
import { AppImages } from '@/projects/AppImages.tsx';
import { GoalPane, specShown } from '@/projects/GoalPane.tsx';
import { OwnsCard } from '@/projects/OwnsCard.tsx';
import { PhotosCard } from '@/projects/PhotosCard.tsx';
import { IncludedCard } from '@/included/IncludedAgent.tsx';
import { AgentSignIn } from '@/projects/AgentSignIn.tsx';
import { SandboxCard } from '@/projects/SandboxCard.tsx';
import { SecretsCard } from '@/projects/SecretsCard.tsx';
import { StepsCard } from '@/projects/StepsCard.tsx';
import { PlanPane } from '@/roadmap/PlanPane.tsx';
import { PublishPane } from '@/releases/PublishPane.tsx';
import { useReleases } from '@/releases/useReleases.ts';
import { useRoadmap } from '@/roadmap/useRoadmap.ts';
import { TAB_ICON, TAB_LABEL } from '@/shell/Palette.tsx';
import { anchorOf, FACTORY_VIEW, isRoad, placeOf, PROJECT_VIEW, TABS } from '@/shell/places.ts';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, Views, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';
import { needsPerson } from '@/specs/labels.ts';
import type { RequestDraft } from '@/specs/RequestBox.tsx';
import { isBoard, SpecsPane, WorkViews } from '@/specs/SpecsPane.tsx';
import { ProjectSkills } from '@/skills/ProjectSkills.tsx';
import { ProjectMap } from '@/tools/ProjectMap.tsx';
import { ProjectTools } from '@/tools/ProjectTools.tsx';
import { WakeUps } from '@/tools/WakeUps.tsx';
import { useWork } from '@/works/useWork.ts';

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

function ProjectSheet() {
  const { viewer } = Route.useRouteContext();
  const { project, objective, aim, steps, sandbox, works, specs } = Route.useLoaderData();
  const at = usePageSearch(Route.useSearch());
  const router = useRouter();
  const ready = project.state === 'ready';
  const slug = project.slug;
  const read = useRoadmap(slug, ready);
  const now = placeOf(at);
  const releases = useReleases(
    slug,
    ready,
    !now.tab || now.tab === 'goal' || now.tab === 'app' || (now.tab === 'work' && isRoad(now.view)),
  );
  const shown = specShown(specs?.specs ?? []);
  const detail = useWork(shown?.lastWork?.id ?? null);
  const [draft, setDraft] = useState<RequestDraft>({ text: '', agent: null, sent: [] });
  // Choosing an e-mail account changes the application's keys: their list is read again.
  const [keysRead, setKeysRead] = useState(0);
  // Taking the databases changes the account the project uses.
  const [toolsRead, setToolsRead] = useState(0);
  useEffect(() => {
    if (!ready) return;
    const target = anchorOf(window.location.hash) ?? now;
    // An address of before leads to its place now, and the bar shows the new one (071).
    if (target.tab !== at.tab || target.view !== at.view)
      at.go(target, true, window.location.hash.slice(1));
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
    slug,
    head: true,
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

  const items: PageTab[] = TABS.map((key) => ({
    key,
    label: TAB_LABEL[key](),
    icon: TAB_ICON[key],
    ...(key === 'work' ? { count: specs?.specs.filter(needsPerson).length ?? 0, todo: true } : {}),
  }));
  const tab = tabOf(now.tab, items);
  const view = now.view;
  const setView = (next: string) => at.go({ tab, view: next }, true);
  const road = tab === 'work' && isRoad(view);
  const board = tab === 'work' && isBoard(view);
  const online = releases.live?.address ?? releases.read?.address ?? null;
  const factory = tab === 'settings' && view !== undefined && view !== PROJECT_VIEW;
  const tools: PageTab[] = [
    { key: 'tools', label: m.connections_tools() },
    { key: 'wakes', label: m.wakes_title() },
    { key: 'map', label: m.tools_map() },
    { key: 'skills', label: m.nav_skills() },
    { key: 'owns', label: m.tools_owns() },
    { key: 'photos', label: m.photos_title() },
    { key: 'secrets', label: m.tools_keys() },
  ];
  const tool = tabOf(tab === 'tools' ? view : undefined, tools);
  const unavailable = <p className="box pg-empty">{m.error_network()}</p>;

  return (
    <Shell
      {...frame}
      tabs={{ items, current: tab, onSelect: (key) => at.go({ tab: key }) }}
      full={board && specs !== null}
      actions={
        online ? (
          <a className="btn" href={online} target="_blank" rel="noreferrer">
            <Icon name="i-eye" />
            {m.app_see()}
          </a>
        ) : undefined
      }
    >
      <Pane on={tab === 'goal'}>
        {specs ? (
          <GoalPane
            project={project}
            told={Boolean(objective)}
            aim={aim}
            list={specs}
            read={read}
            draft={draft}
            onDraft={setDraft}
            test={releases.read?.address ?? null}
            releases={releases}
            shown={shown}
            detail={detail}
            on={tab === 'goal'}
            view={tab === 'goal' ? view : undefined}
            onView={(next) => at.go({ tab, ...(next ? { view: next } : {}) })}
          />
        ) : (
          unavailable
        )}
      </Pane>
      <Pane on={tab === 'work'}>
        {road ? (
          <>
            <WorkViews view={view} onView={setView} />
            <PlanPane slug={slug} read={read} view={view} releases={releases} onView={setView} />
          </>
        ) : specs ? (
          <SpecsPane
            project={project}
            read={read}
            on={board}
            list={specs}
            works={works}
            view={tab === 'work' ? view : undefined}
            onView={setView}
            draft={draft}
            onDraft={setDraft}
          />
        ) : (
          unavailable
        )}
      </Pane>
      <Pane on={tab === 'app'}>
        <AppImages
          project={project}
          shown={shown}
          detail={detail}
          test={releases.read?.address ?? null}
        />
        <PublishPane slug={slug} name={project.name} releases={releases} />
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
        <Views
          label={m.tab_settings()}
          items={[
            { key: PROJECT_VIEW, label: m.settings_project() },
            { key: FACTORY_VIEW, label: m.factory_yours() },
          ]}
          current={factory ? FACTORY_VIEW : PROJECT_VIEW}
          onSelect={setView}
        />
        <Pane on={factory}>
          <FactoryPane
            slug={slug}
            on={factory}
            station={factory && view !== FACTORY_VIEW ? view : undefined}
            onStation={(next) => setView(next ?? FACTORY_VIEW)}
            agents={specs?.agents ?? []}
            onAgents={() => void router.invalidate()}
          />
        </Pane>
        <Pane on={!factory}>
          <div className="g-main">
            <div className="stack">
              <PeopleCard slug={slug} />
              <AutonomyCard slug={slug} on={tab === 'settings' && !factory} />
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
      </Pane>
    </Shell>
  );
}
