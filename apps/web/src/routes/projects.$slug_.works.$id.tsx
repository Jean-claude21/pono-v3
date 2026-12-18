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
import { Markdown } from '@/works/Markdown.tsx';
import { Facts } from '@/works/Facts.tsx';
import {
  clock,
  dateTime,
  duration,
  isLive,
  RULE_LABEL,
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

type Item = WorkItemResponse['item'];
type Line =
  | { key: string; at: string; kind: 'message' | 'thought'; text: string }
  | {
      key: string;
      at: string;
      kind: 'tool';
      title: string;
      status: string;
      /** The rule's decision on this command, when the agent asked. */
      policy?: { decision: 'allowed' | 'refused'; rule: string | null };
    }
  | { key: string; at: string; kind: 'plan'; entries: { content: string; status: string }[] }
  | { key: string; at: string; kind: 'other'; item: Item };

/**
 * The feed as a person reads it: the agent's words joined into paragraphs, each tool once with
 * its latest status, only the latest plan.
 */
function linesOf(items: WorkItemResponse[], summary: string | null): Line[] {
  const lines: Line[] = [];
  const tools = new Map<string, Extract<Line, { kind: 'tool' }>>();
  let plan: Extract<Line, { kind: 'plan' }> | null = null;
  for (const { seq, at, item } of items) {
    const last = lines[lines.length - 1];
    if (item.kind === 'message' || item.kind === 'thought') {
      if (last && last.kind === item.kind) last.text += item.text;
      else lines.push({ key: `s${seq}`, at, kind: item.kind, text: item.text });
    } else if (item.kind === 'tool') {
      const id = item.id;
      const known = tools.get(id);
      if (known) {
        known.status = item.status;
        if (item.title) known.title = item.title;
      } else {
        const line = {
          key: `s${seq}`,
          at,
          kind: 'tool' as const,
          title: item.title || id,
          status: item.status,
        };
        tools.set(id, line);
        lines.push(line);
      }
    } else if (item.kind === 'plan') {
      if (plan) lines.splice(lines.indexOf(plan), 1);
      plan = {
        key: `s${seq}`,
        at,
        kind: 'plan',
        entries: item.entries,
      };
      lines.push(plan);
    } else if (item.kind === 'policy') {
      // Shown on the command it decided, when that command is in the feed.
      const tool = [...tools.values()].reverse().find((t) => t.title === item.title && !t.policy);
      if (tool) tool.policy = { decision: item.decision, rule: item.rule };
      else lines.push({ key: `s${seq}`, at, kind: 'other', item });
    } else if (item.kind !== 'stderr') {
      lines.push({ key: `s${seq}`, at, kind: 'other', item });
    }
  }
  // The last words are the summary, shown above once the work ended.
  const last = lines[lines.length - 1];
  if (summary && last?.kind === 'message' && last.text.trim() === summary) lines.pop();
  return lines;
}

function FeedLine({ line, workId, ready }: { line: Line; workId: string; ready: Set<string> }) {
  const time = <time dateTime={line.at}>{clock(line.at)}</time>;
  if (line.kind === 'message')
    return (
      <li className="wf-msg">
        {time}
        <i aria-hidden="true" />
        <Markdown text={line.text} />
      </li>
    );
  if (line.kind === 'thought')
    return (
      <li className="wf-thought">
        {time}
        <i aria-hidden="true" />
        <p>
          <b>{m.work_thought()}</b> {line.text}
        </p>
      </li>
    );
  if (line.kind === 'tool')
    return (
      <li
        className={
          line.policy?.decision === 'refused' ? 'wf-tool is-refused' : `wf-tool is-${line.status}`
        }
      >
        {time}
        <i aria-hidden="true" />
        <p>
          <span className="mono wf-cmd" title={line.title}>
            {line.title}
          </span>
          {line.policy ? (
            <small
              className={line.policy.decision === 'refused' ? 'wf-rule is-refused' : 'wf-rule'}
            >
              <Icon name={line.policy.decision === 'refused' ? 'i-shield' : 'i-check'} />
              {line.policy.decision === 'allowed'
                ? m.work_policy_allowed()
                : line.policy.rule && RULE_LABEL[line.policy.rule]
                  ? m.work_policy_refused_because({ rule: RULE_LABEL[line.policy.rule]!() })
                  : m.work_policy_refused()}
            </small>
          ) : null}
        </p>
      </li>
    );
  if (line.kind === 'plan')
    return (
      <li className="wf-plan">
        {time}
        <i aria-hidden="true" />
        <ul>
          {line.entries.map((entry, i) => (
            <li key={i} className={`is-${entry.status}`}>
              <Icon name={entry.status === 'completed' ? 'i-check' : 'i-minus'} />
              {entry.content}
            </li>
          ))}
        </ul>
      </li>
    );
  if (line.kind !== 'other') return null;
  const item = line.item;
  if (item.kind === 'policy') {
    const refused = item.decision === 'refused';
    return (
      <li className={refused ? 'wf-policy is-refused' : 'wf-policy'}>
        {time}
        <i aria-hidden="true" />
        <p>
          <b>
            <Icon name={refused ? 'i-shield' : 'i-check'} />
            {refused ? m.work_policy_refused() : m.work_policy_allowed()}
          </b>{' '}
          <span className="mono">{item.title}</span>
          {refused && item.rule && RULE_LABEL[item.rule] ? (
            <small>{RULE_LABEL[item.rule]!()}</small>
          ) : null}
        </p>
      </li>
    );
  }
  if (item.kind === 'step') {
    const src = `/v1/works/${workId}/captures/${encodeURIComponent(item.key)}`;
    return (
      <li className={`wf-step is-${item.source}`}>
        {time}
        <i aria-hidden="true" />
        <div className="wf-step-b">
          <p>
            <b>{item.source === 'commit' ? m.work_step_commit() : m.work_step_agent()}</b>{' '}
            {item.text}
          </p>
          {ready.has(item.key) ? (
            <a
              className="wf-shot"
              href={src}
              target="_blank"
              rel="noreferrer"
              title={m.work_capture_open()}
            >
              <img src={src} alt={m.work_capture_alt({ text: item.text })} loading="lazy" />
            </a>
          ) : (
            <small className="wf-shot-wait">{m.work_capture_wait()}</small>
          )}
        </div>
      </li>
    );
  }
  if (item.kind === 'link')
    return (
      <li className={item.state === 'down' ? 'wf-link is-down' : 'wf-link'}>
        {time}
        <i aria-hidden="true" />
        <p>{item.state === 'down' ? m.work_link_down() : m.work_link_up()}</p>
      </li>
    );
  if (item.kind === 'agent_exit')
    return (
      <li className="wf-link is-down">
        {time}
        <i aria-hidden="true" />
        <p>{m.work_agent_exit({ code: String(item.code ?? '?') })}</p>
      </li>
    );
  return null;
}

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

  const lines = useMemo(
    () => linesOf(items, !isLive(work.state) ? work.summary : null),
    [items, work.state, work.summary],
  );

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
  return (
    <Shell title={m.works_title()} current="/projects" viewer={viewer}>
      <div className="thread">
        <div className="col">
          <div className="projects-head">
            <a className="btn ghost" href={`/projects/${slug}`}>
              <Icon name="i-back" />
              {m.work_back()}
            </a>
            <span className={workStateClass(work.state)}>
              {live ? <span className="live" aria-hidden="true" /> : <i aria-hidden="true" />}
              {WORK_STATE_LABEL[work.state]()}
            </span>
          </div>

          <section className="box" aria-labelledby="work-request">
            <header className="box-h">
              <h2 id="work-request">{m.work_request()}</h2>
              <span className="sp" />
              <span className="works-agent">
                <Icon name={brand.icon} />
                {brand.name}
              </span>
            </header>
            <div className="box-b works-b">
              <p className="work-request">{work.request}</p>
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
                    <a className="lnk" href="/agents">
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
                        <a className="lnk" href="/agents">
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

          {work.summary && !live ? (
            <section className="box" aria-labelledby="work-summary">
              <header className="box-h">
                <h2 id="work-summary">{m.work_summary()}</h2>
              </header>
              <div className="box-b">
                <Markdown className="work-summary" text={work.summary} />
              </div>
            </section>
          ) : null}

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
        </div>
      </div>
    </Shell>
  );
}
