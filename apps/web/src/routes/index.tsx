import { zone } from '@/shell/zone.ts';
import { useState, type ReactNode } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type {
  AgentsResponse,
  BoardResponse,
  IncludedResponse,
  MeResponse,
  MinutesResponse,
  ProjectsResponse,
  ShotsResponse,
  WaitingResponse,
} from '@pono/contracts';
import ponoLandingCss from '@pono/design/pono-landing.css?url';
import { requireMember } from '@/account/guards.ts';
import type { AssistantsList } from '@/account/AssistantsCard.tsx';
import { SummaryMoment } from '@/account/SummaryMoment.tsx';
import { getDoorOpen, sendJson } from '@/account/viewer.ts';
import { Board } from '@/board/Board.tsx';
import { useBoard } from '@/board/useBoard.ts';
import { ProjectShot, type LatestShot } from '@/inbox/ProjectShot.tsx';
import {
  decisionsOf,
  decisionTitle,
  isUrgent,
  readWaiting,
  type Decision,
} from '@/inbox/waiting.ts';
import { Today } from '@/inbox/Today.tsx';
import { Landing } from '@/landing/Landing.tsx';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';

/**
 * What the home shows: the person's minutes, never an amount (spec 013), what waits for their word
 * (spec 027), the latest image of each project, and the first steps while there is no project (038b).
 */
const loadHome = createServerFn({ method: 'GET' }).handler(async () => {
  const headers = { cookie: getRequestHeader('cookie') ?? '' };
  const read = async <T,>(path: string): Promise<T | null> => {
    const response = await fetch(`${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}${path}`, {
      headers,
    });
    return response.ok ? ((await response.json()) as T) : null;
  };
  const [minutes, waiting, shots, projects, board] = await Promise.all([
    read<MinutesResponse>('/v1/me/minutes'),
    read<WaitingResponse>('/v1/me/waiting'),
    read<ShotsResponse>('/v1/me/shots'),
    read<ProjectsResponse>('/v1/projects'),
    read<BoardResponse>('/v1/me/board'),
  ]);
  const first = projects?.projects.length === 0;
  const [assistants, agents, included] = first
    ? await Promise.all([
        read<AssistantsList>('/v1/assistants'),
        read<AgentsResponse>('/v1/agents'),
        read<IncludedResponse>('/v1/me/included'),
      ])
    : [null, null, null];
  return {
    minutes,
    waiting,
    shots: shots?.shots ?? [],
    board: board?.cards ?? null,
    projects: projects?.projects ?? [],
    start: first
      ? {
          assistant: Boolean(assistants?.assistants.length),
          agent: Boolean(agents?.agents.some((a) => a.connectedAt)),
          trial: Boolean(included?.available && included.leftPercent > 0),
        }
      : null,
  };
});

export const Route = createFileRoute('/')({
  validateSearch: pageSearch,
  // A visitor reads what Pono is; a person who signed in finds their console.
  beforeLoad: ({ context }) => {
    if (context.viewer) requireMember(context.viewer);
  },
  loader: async ({ context }) =>
    context.viewer
      ? { viewer: context.viewer, home: await loadHome(), open: false }
      : { viewer: null, home: null, open: await getDoorOpen() },
  head: ({ loaderData }) =>
    loaderData?.home
      ? {}
      : {
          meta: [
            { title: `${m.meta_title()} · ${m.land_title()}` },
            { name: 'description', content: m.land_lede() },
            { property: 'og:title', content: `${m.meta_title()} · ${m.land_title()}` },
            { property: 'og:description', content: m.land_lede() },
            { property: 'og:type', content: 'website' },
          ],
          links: [{ rel: 'stylesheet', href: ponoLandingCss }],
        },
  component: Index,
});

function Index() {
  const { viewer, home, open } = Route.useLoaderData();
  return viewer && home ? <Home viewer={viewer} home={home} /> : <Landing open={open} />;
}

const KIND: Record<Decision['kind'], { label: () => string; tone: string }> = {
  validate: { label: m.inbox_kind_validate, tone: 'state wait' },
  review: { label: m.inbox_kind_review, tone: 'state wait' },
  stuck: { label: m.inbox_kind_stuck, tone: 'state bad' },
  limit: { label: m.inbox_kind_limit, tone: 'state' },
  secret: { label: m.inbox_kind_secret, tone: 'state bad' },
  release: { label: m.inbox_kind_release, tone: 'state bad' },
  signal: { label: m.inbox_kind_signal, tone: 'state bad' },
  loop: { label: m.inbox_kind_loop, tone: 'state wait' },
  instruction: { label: m.inbox_kind_instruction, tone: 'state wait' },
  goal: { label: m.inbox_kind_goal, tone: 'state wait' },
  ask: { label: m.inbox_kind_ask, tone: 'state wait' },
  ring: { label: m.inbox_kind_ring, tone: 'state wait' },
};

function Home({
  viewer,
  home,
}: Readonly<{ viewer: MeResponse; home: Awaited<ReturnType<typeof loadHome>> }>) {
  const { minutes, waiting: loaded, shots, start, board, projects } = home;
  const at = usePageSearch(Route.useSearch());
  const read = useBoard(null, true, board);
  // An answer given on the board leaves « À décider » too.
  const [waiting, setWaiting] = useState(loaded);
  const again = () => void readWaiting().then((now) => now && setWaiting(now));
  const date = new Intl.DateTimeFormat(getLocale(), {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: zone(),
  });
  const decisions = decisionsOf(waiting?.items ?? []);
  const slugs = [...new Set(decisions.map((d) => d.project.slug))];
  const urgent = slugs.filter((s) => decisions.some((d) => d.project.slug === s && isUrgent(d)));
  const later = slugs.filter((s) => !urgent.includes(s));
  const items: PageTab[] = [
    { key: 'today', label: m.home_tab_today() },
    { key: 'board', label: m.home_tab_board() },
    { key: 'decide', label: m.inbox_title(), count: decisions.length, todo: true },
    ...(waiting?.mail.available ? [{ key: 'mail', label: m.home_tab_mail() }] : []),
  ];
  const tab = tabOf(at.tab, items);
  const part = (title: string, note: string, list: string[]) =>
    list.length ? (
      <section className="part">
        <header>
          <h2>{title}</h2>
          <p>{note}</p>
        </header>
        <div className="wt-g">
          {list.map((slug) => (
            <Waiting
              key={slug}
              decisions={decisions.filter((d) => d.project.slug === slug)}
              shot={shots.find((s) => s.slug === slug)}
              date={date}
            />
          ))}
        </div>
      </section>
    ) : null;

  return (
    <Shell
      title={m.nav_home()}
      current="/"
      viewer={viewer}
      tabs={{ items, current: tab, onSelect: (key) => at.go({ tab: key }) }}
      full={tab === 'board' && !start}
    >
      <Pane on={tab === 'today'}>
        {start ? (
          <FirstSteps {...start} />
        ) : (
          <Today
            projects={projects}
            cards={read.cards ?? []}
            decisions={decisions}
            onAll={() => at.go({ tab: 'decide' })}
          />
        )}
      </Pane>
      <Pane on={tab === 'board'}>
        {start ? <FirstSteps {...start} /> : <Board read={read} shots={shots} onChanged={again} />}
      </Pane>
      <Pane on={tab === 'decide'}>
        {!decisions.length ? (
          <p className="box pg-empty">{waiting ? m.inbox_empty() : m.error_network()}</p>
        ) : null}
        {part(m.home_urgent(), m.home_urgent_note(), urgent)}
        {part(urgent.length ? m.home_later() : m.home_now(), m.home_later_note(), later)}
        <footer className="home-foot">
          <p className="msg">{m.home_tagline()}</p>
          {minutes && minutes.works > 0 ? (
            <p className="st-note">
              {m.home_minutes({ minutes: String(minutes.minutes), works: String(minutes.works) })}
            </p>
          ) : null}
        </footer>
      </Pane>
      {waiting?.mail.available ? (
        <Pane on={tab === 'mail'}>
          <div className="g-2">
            <section className="box" aria-label={m.inbox_mail()}>
              <div className="box-b">
                <MailSwitch initial={waiting.mail.enabled} />
              </div>
            </section>
            <section className="box" aria-label={m.summary_title()}>
              <div className="box-b home-summary">
                <SummaryMoment initial={waiting.summary} format={date} />
              </div>
            </section>
          </div>
        </Pane>
      ) : null}
    </Shell>
  );
}

/** One project that waits for the person: its application, then each decision. */
function Waiting({
  decisions,
  shot,
  date,
}: Readonly<{
  decisions: Decision[];
  shot: LatestShot | undefined;
  date: Intl.DateTimeFormat;
}>) {
  const project = decisions[0]!.project;
  const detail = (d: Decision) =>
    [
      d.verdict
        ? m.inbox_verdict({ pass: String(d.verdict.pass), total: String(d.verdict.total) })
        : null,
      d.verdict?.fail ? m.verdict_failed({ count: String(d.verdict.fail) }) : null,
      d.from === undefined
        ? null
        : d.from
          ? m.shared_proposed_by({ login: d.from })
          : m.inbox_from_former(),
      d.held ? (d.held === 'budget' ? m.inbox_held_budget() : m.inbox_held_no_window()) : null,
      d.resumesAt
        ? m.inbox_resumes({ date: date.format(new Date(d.resumesAt)) })
        : m.inbox_since({ date: date.format(new Date(d.since)) }),
    ]
      .filter(Boolean)
      .join(' · ');
  return (
    <article className="wt">
      <ProjectShot shot={shot} name={project.name} />
      <div>
        <h3>
          <a href={`/projects/${project.slug}`}>{project.name}</a>
        </h3>
        <ul>
          {decisions.map((d) => (
            <li key={`${d.kind}-${d.path}-${d.subject}`}>
              <a href={d.path}>
                <b>{decisionTitle(d)}</b>
                <span className={KIND[d.kind].tone}>
                  <i aria-hidden="true" />
                  {KIND[d.kind].label()}
                </span>
                <small>{detail(d)}</small>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/** The first visit: three steps, each with where it really stands. */
function FirstSteps({
  assistant,
  agent,
  trial,
}: Readonly<{ assistant: boolean; agent: boolean; trial: boolean }>) {
  // With the trial, linking an agent can wait: the idea comes first (spec 064).
  const ready = agent || trial;
  const step = (
    n: number,
    title: string,
    text: string,
    done: boolean | null,
    href: string,
    label: string,
    main: boolean,
    state?: string,
  ): ReactNode => (
    <section className="box" aria-labelledby={`first-${n}`}>
      <header className="box-h">
        <h2 id={`first-${n}`}>
          {n}. {title}
        </h2>
        <span className="sp" />
        {done === null ? null : (
          <span className={done ? 'state ok' : 'state wait'}>
            <i aria-hidden="true" />
            {state ?? (done ? m.first_done() : m.first_todo())}
          </span>
        )}
      </header>
      <div className="box-b stack">
        <p className="msg">{text}</p>
        <div className="acts">
          <a className={main ? 'btn pri' : 'btn'} href={href}>
            {label}
          </a>
        </div>
      </div>
    </section>
  );
  return (
    <div className="g-3">
      {step(
        1,
        m.first_assistant(),
        m.first_assistant_text(),
        assistant,
        '/connections',
        m.first_assistant_go(),
        !assistant,
      )}
      {step(
        2,
        m.first_agent(),
        trial && !agent ? m.included_first() : m.first_agent_text(),
        ready,
        '/connections?tab=agents',
        m.first_agent_go(),
        assistant && !ready,
        trial && !agent ? m.included_on() : undefined,
      )}
      {step(
        3,
        m.first_idea(),
        m.first_idea_text(),
        null,
        '/projects/new',
        m.projects_new(),
        assistant && ready,
      )}
    </div>
  );
}

/** The person's choice about « À décider » e-mails, kept on her account (spec 027). */
function MailSwitch({ initial }: { initial: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = async (next: boolean) => {
    setSaving(true);
    setFailed(false);
    setEnabled(next);
    const response = await sendJson('PUT', '/v1/me/waiting/mail', { enabled: next }).catch(
      () => null,
    );
    if (!response?.ok) {
      setEnabled(!next);
      setFailed(true);
    }
    setSaving(false);
  };
  return (
    <div className="inbox-mail">
      <label className="terms" htmlFor="inbox-mail">
        <input
          id="inbox-mail"
          type="checkbox"
          checked={enabled}
          disabled={saving}
          onChange={(event) => void change(event.target.checked)}
          aria-describedby="inbox-mail-hint"
        />
        <span>{m.inbox_mail()}</span>
      </label>
      <p className="inbox-hint" id="inbox-mail-hint">
        {m.inbox_mail_hint()}
      </p>
      {failed ? (
        <p className="err" role="alert">
          {m.inbox_mail_error()}
        </p>
      ) : null}
    </div>
  );
}
