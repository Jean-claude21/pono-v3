import { useEffect, useMemo, useState } from 'react';
import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { BRANDS, Icon } from '@pono/design';
import type { WorkDetailResponse, WorkItemResponse, WorkResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';
import { Markdown } from '@/works/Markdown.tsx';
import { Facts } from '@/works/Facts.tsx';
import { FeedLine, linesOf } from '@/works/Feed.tsx';
import { spoken } from '@/works/spoken.ts';
import {
  dateTime,
  duration,
  isLive,
  SECRET_LABEL,
  WORK_FAILURE,
  WORK_STATE_LABEL,
  workProblem,
  workStateClass,
} from '@/works/labels.ts';

const loadWork = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/works/${encodeURIComponent(id)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`work: ${response.status}`);
    return (await response.json()) as WorkDetailResponse;
  });

export const Route = createFileRoute('/projects/$slug_/works/$id')({
  validateSearch: pageSearch,
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const detail = await loadWork({ data: params.id });
    if (!detail || detail.work.projectSlug !== params.slug) throw notFound();
    return detail;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${loaderData?.work.request.split('\n')[0]?.slice(0, 60) ?? m.works_title()} · ${m.meta_title()}`,
      },
    ],
  }),
  component: WorkPage,
});

/** What became of the agent's commits: the pull request, or why nothing was pushed. */
function DeliveryView({ delivery }: { delivery: NonNullable<WorkResponse['delivery']> }) {
  if (delivery.state === 'delivering')
    return (
      <span className="state">
        <span className="live" aria-hidden="true" />
        {m.work_delivery_delivering()}
      </span>
    );
  if (delivery.state === 'nothing') return <span>{m.work_delivery_nothing()}</span>;
  if (delivery.state === 'failed')
    return <span className="wf-bad">{m.work_delivery_failed()}</span>;
  if (delivery.state === 'pushed')
    return (
      <span className="delivery">
        <a className="lnk" href={delivery.prUrl} target="_blank" rel="noreferrer">
          {m.work_delivery_pushed({ number: String(delivery.prNumber) })}
        </a>
        <small>
          {m.work_delivery_commits({ commits: String(delivery.commits) })} ·{' '}
          <span className="mono">{delivery.sha.slice(0, 7)}</span>
        </small>
        <Facts delivery={delivery} />
      </span>
    );
  return (
    <span className="delivery">
      <span className="wf-bad">{m.work_delivery_refused()}</span>
      <ul className="refusals">
        {delivery.refusals.map((refusal, i) => (
          <li key={i}>
            <Icon name="i-shield" />
            {refusal.rule === 'ci'
              ? m.work_refusal_ci({ path: refusal.path })
              : refusal.rule === 'secret'
                ? m.work_refusal_secret({
                    path: refusal.path,
                    kind: (SECRET_LABEL[refusal.kind] ?? (() => refusal.kind))(),
                  })
                : m.work_refusal_size()}
          </li>
        ))}
      </ul>
      <small>{m.work_delivery_refused_next()}</small>
    </span>
  );
}

function WorkPage() {
  const { viewer } = Route.useRouteContext();
  const loaded = Route.useLoaderData();
  const navigate = useNavigate();
  const at = usePageSearch(Route.useSearch());
  const [work, setWork] = useState<WorkResponse>(loaded.work);
  const [items, setItems] = useState<WorkItemResponse[]>(loaded.items);
  const [shots, setShots] = useState<string[]>(loaded.captures);
  const ready = useMemo(() => new Set(shots), [shots]);
  const [busy, setBusy] = useState<null | 'stop' | 'again'>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [next, setNext] = useState('');
  const [, tick] = useState(0);
  const live = isLive(work.state);
  const slug = work.projectSlug;

  useEffect(() => {
    setWork(loaded.work);
    setItems(loaded.items);
    setShots(loaded.captures);
  }, [loaded]);

  // The live feed: the server sends what was kept, then each new line, then the end.
  useEffect(() => {
    if (!isLive(loaded.work.state)) return;
    const source = new EventSource(`/v1/works/${loaded.work.id}/stream`);
    source.addEventListener('item', (event) => {
      const next = JSON.parse((event as MessageEvent<string>).data) as WorkItemResponse;
      setItems((current) =>
        current.some((i) => i.seq === next.seq)
          ? current
          : [...current, next].sort((a, b) => a.seq - b.seq),
      );
    });
    source.addEventListener('capture', (event) => {
      const { key } = JSON.parse((event as MessageEvent<string>).data) as { key: string };
      setShots((current) => (current.includes(key) ? current : [...current, key]));
    });
    source.addEventListener('work', (event) => {
      const next = JSON.parse((event as MessageEvent<string>).data) as WorkResponse;
      setWork(next);
      if (!isLive(next.state)) source.close();
    });
    return () => source.close();
  }, [loaded.work.id, loaded.work.state]);

  // The duration moves while the work runs.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [live]);

  const lines = useMemo(() => linesOf(items), [items]);

  async function stop() {
    setBusy('stop');
    setProblem(null);
    const response = await sendJson('POST', `/v1/works/${work.id}/cancel`).catch(() => null);
    setBusy(null);
    if (!response) return setProblem(m.error_network());
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      setProblem(workProblem(body?.error?.code));
    }
  }

  /** A new work: on the same branch when there is one (same PR), else a fresh one. */
  async function launchNext(prompt: string) {
    setBusy('again');
    setProblem(null);
    const response = await (
      work.branch
        ? sendJson('POST', `/v1/works/${work.id}/continue`, { prompt })
        : sendJson('POST', `/v1/projects/${slug}/works`, { prompt, agent: work.agent })
    ).catch(() => null);
    if (!response) {
      setBusy(null);
      return setProblem(m.error_network());
    }
    const body = (await response.json().catch(() => null)) as
      (WorkResponse & { error?: { code?: string } }) | null;
    if (!response.ok || !body?.id) {
      setBusy(null);
      return setProblem(workProblem(body?.error?.code));
    }
    setBusy(null);
    await navigate({ to: '/projects/$slug/works/$id', params: { slug, id: body.id } });
  }

  const brand = BRANDS[work.agent]!;
  const pages: PageTab[] = [
    { key: 'feed', label: m.work_feed() },
    { key: 'report', label: m.spec_tab_report() },
    { key: 'request', label: m.work_request() },
  ];
  const tab = tabOf(at.tab, pages);
  return (
    <Shell
      title={work.request.split('\n')[0] ?? m.works_title()}
      current="/projects"
      viewer={viewer}
      crumb={{ label: slug, href: `/projects/${slug}` }}
      state={
        <span className={workStateClass(work.state)}>
          {live ? <span className="live" aria-hidden="true" /> : <i aria-hidden="true" />}
          {WORK_STATE_LABEL[work.state]()}
        </span>
      }
      tabs={{ items: pages, current: tab, onSelect: (key) => at.go({ tab: key }) }}
    >
      <div className="g-main">
        <div className="g-col">
          <Pane on={tab === 'feed'}>
            <section className="box" aria-labelledby="work-feed">
              <header className="box-h">
                <h2 id="work-feed">{m.work_feed()}</h2>
                <span className="sp" />
                {live ? (
                  <span className="state">
                    <span className="live" aria-hidden="true" />
                    {m.work_live()}
                  </span>
                ) : null}
              </header>
              <div className="box-b">
                {lines.length === 0 ? (
                  <p className="st-note">{m.work_feed_empty()}</p>
                ) : (
                  <ol className="work-feed" aria-live={live ? 'polite' : 'off'}>
                    {lines.map((line) => (
                      <FeedLine key={line.key} line={line} workId={work.id} ready={ready} />
                    ))}
                  </ol>
                )}
              </div>
            </section>
          </Pane>
          <Pane on={tab === 'report'}>
            {work.summary && !live ? (
              <section className="box" aria-labelledby="work-summary">
                <header className="box-h">
                  <h2 id="work-summary">{m.work_summary()}</h2>
                </header>
                <div className="box-b">
                  <Markdown className="work-summary" text={spoken(work.summary)} />
                </div>
              </section>
            ) : (
              <p className="box pg-empty">{m.spec_report_none()}</p>
            )}
          </Pane>
          <Pane on={tab === 'request'}>
            <section className="box" aria-labelledby="work-request">
              <header className="box-h">
                <h2 id="work-request">{m.work_request()}</h2>
              </header>
              <div className="box-b">
                <p className="work-request">{work.request}</p>
              </div>
            </section>
          </Pane>
        </div>
        <section className="box first-ph" aria-labelledby="work-state">
          <header className="box-h">
            <h2 id="work-state">{m.work_about()}</h2>
            <span className="sp" />
            <span className="works-agent">
              <Icon name={brand.icon} />
              {brand.name}
            </span>
          </header>
          <div className="box-b works-b">
            <p className="st-note">
              {m.work_started_at({ date: dateTime(work.createdAt) })} ·{' '}
              {m.work_duration({ duration: duration(work.createdAt, work.endedAt) })}
            </p>
            {work.specId ? (
              <p className="st-note">
                {m.work_spec_note()}{' '}
                <a className="lnk" href={`/projects/${slug}/specs/${work.specId}`}>
                  {m.work_spec_link()}
                </a>
              </p>
            ) : null}
            {work.branch ? (
              <dl className="sheet">
                <div>
                  <dt>{m.work_branch()}</dt>
                  <dd className="mono">{work.branch}</dd>
                </div>
                {work.delivery ? (
                  <div>
                    <dt>{m.work_delivery()}</dt>
                    <dd>
                      <DeliveryView delivery={work.delivery} />
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
            {work.state === 'waiting_quota' ? (
              <p className="err" role="status">
                <Icon name="i-clock" />
                <span>
                  {work.resetsAt
                    ? m.work_waiting_quota({ date: dateTime(work.resetsAt) })
                    : m.work_waiting_quota_unknown()}{' '}
                  <a className="lnk" href="/connections?tab=agents">
                    {m.work_to_agents()}
                  </a>
                </span>
              </p>
            ) : null}
            {work.failure ? (
              <p className="err" role="alert">
                <Icon name="i-alert" />
                <span>
                  {(WORK_FAILURE[work.failure] ?? WORK_FAILURE.agent_error!)()}
                  {work.failure === 'agent_token_rejected' ? (
                    <>
                      {' '}
                      <a className="lnk" href="/connections?tab=agents">
                        {m.work_to_agents()}
                      </a>
                    </>
                  ) : null}
                </span>
              </p>
            ) : null}
            {problem ? (
              <p className="err" role="alert">
                <Icon name="i-alert" />
                <span>{problem}</span>
              </p>
            ) : null}
            <div className="acts">
              {live ? (
                <button
                  type="button"
                  className="btn"
                  onClick={stop}
                  disabled={busy !== null || work.state === 'starting'}
                >
                  {busy === 'stop' ? m.work_stopping() : m.work_stop()}
                </button>
              ) : work.specId ? null : (
                <button
                  type="button"
                  className={work.branch ? 'btn' : 'btn pri'}
                  onClick={() => launchNext(work.request)}
                  disabled={busy !== null}
                >
                  {m.work_relaunch()}
                </button>
              )}
            </div>
            {!live && work.branch && !work.specId ? (
              <form
                className="works-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void launchNext(next);
                }}
              >
                <div className="field">
                  <label htmlFor="work-next">{m.work_continue_label()}</label>
                  <textarea
                    id="work-next"
                    className="in-ta"
                    rows={3}
                    maxLength={8000}
                    value={next}
                    onChange={(event) => setNext(event.target.value)}
                    aria-describedby="work-next-hint"
                  />
                  <p id="work-next-hint" className="st-note">
                    {m.work_continue_hint()}
                  </p>
                </div>
                <div className="works-go">
                  <span className="sp" />
                  <button
                    type="submit"
                    className="btn pri"
                    disabled={busy !== null || next.trim().length < 3}
                  >
                    {m.work_continue()}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </section>
      </div>
    </Shell>
  );
}
