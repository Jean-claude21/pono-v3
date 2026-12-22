import { useState } from 'react';
import { createFileRoute, notFound, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { BRANDS, Icon } from '@pono/design';
import type { SpecDetailResponse, SpecResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';
import { Markdown } from '@/works/Markdown.tsx';
import { Facts } from '@/works/Facts.tsx';
import { Criteria } from '@/specs/Criteria.tsx';
import { Review } from '@/specs/Review.tsx';
import {
  dateTime,
  WORK_STATE_LABEL,
  workProblem,
  workStateClass,
  type WorkState,
} from '@/works/labels.ts';
import {
  GATE_NOTE,
  gateNote,
  SPEC_STATE_LABEL,
  specFailure,
  specStateClass,
} from '@/specs/labels.ts';

const loadSpec = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/specs/${encodeURIComponent(id)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`spec: ${response.status}`);
    return (await response.json()) as SpecDetailResponse;
  });

export const Route = createFileRoute('/projects/$slug_/specs/$id')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async ({ params }) => {
    const detail = await loadSpec({ data: params.id });
    if (!detail || detail.spec.projectSlug !== params.slug) throw notFound();
    return detail;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${loaderData ? `${loaderData.spec.number} ${loaderData.spec.title}` : m.specs_title()} · ${m.meta_title()}`,
      },
    ],
  }),
  component: SpecPage,
});

const DECISION_LABEL = (gate: string, answer: string) =>
  answer === 'abandon'
    ? m.spec_decision_abandon()
    : answer === 'change'
      ? m.spec_decision_change()
      : gate === 'review'
        ? m.spec_decision_review_yes()
        : m.spec_decision_validate_yes();

function SpecPage() {
  const { viewer } = Route.useRouteContext();
  const { spec, works, decisions, checks } = Route.useLoaderData();
  const delivered = spec.lastWork?.delivery?.state === 'pushed' ? spec.lastWork.delivery : null;
  const router = useRouter();
  const [busy, setBusy] = useState<null | string>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [change, setChange] = useState('');
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const slug = spec.projectSlug;

  async function act(path: string, body: unknown, what: string) {
    setBusy(what);
    setProblem(null);
    // Opened before the request, so the browser lets the preview tab through.
    const tab = what === 'preview' ? window.open('', '_blank') : null;
    const response = await sendJson('POST', path, body).catch(() => null);
    setBusy(null);
    setConfirmAbandon(false);
    if (!response) {
      tab?.close();
      return setProblem(m.error_network());
    }
    if (!response.ok) {
      tab?.close();
      const error = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      return setProblem(
        error?.error?.code === 'decision_not_allowed'
          ? m.specs_error_not_allowed()
          : workProblem(error?.error?.code),
      );
    }
    if (what === 'preview') {
      const { url } = (await response.json()) as { url: string };
      if (tab) tab.location.href = url;
      else window.location.href = url;
      return;
    }
    setChange('');
    await router.invalidate();
  }
  const decide = (answer: string, comment?: string) =>
    act(`/v1/specs/${spec.id}/decide`, { answer, ...(comment ? { comment } : {}) }, answer);

  const brand = BRANDS[spec.agent]!;
  const canChange = spec.gate === 'review' || spec.gate === 'stuck';
  const canAbandon = spec.state !== 'on_staging' && spec.state !== 'abandoned';

  return (
    <Shell title={m.specs_title()} current="/projects" viewer={viewer}>
      <div className="thread">
        <div className="col">
          <div className="projects-head">
            <a className="btn ghost" href={`/projects/${slug}`}>
              <Icon name="i-back" />
              {m.spec_back()}
            </a>
            <span className={specStateClass(spec.state)}>
              <i aria-hidden="true" />
              {SPEC_STATE_LABEL[spec.state]()}
            </span>
          </div>

          <section className="box" aria-labelledby="spec-title">
            <header className="box-h">
              <h2 id="spec-title">
                <span className="mono spec-no">{spec.number}</span> {spec.title}
              </h2>
              <span className="sp" />
              <span className="works-agent">
                <Icon name={brand.icon} />
                {brand.name}
              </span>
            </header>
            <div className="box-b works-b">
              {gateNote(spec) ? <p className="msg">{gateNote(spec)}</p> : null}
              <dl className="sheet">
                {spec.review ? (
                  <div>
                    <dt>{m.review_title()}</dt>
                    <dd>
                      <Review slug={slug} review={spec.review} />
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt>{m.spec_request()}</dt>
                  <dd className="work-request">{spec.request}</dd>
                </div>
                {spec.criteria.length ? (
                  <div>
                    <dt>{m.spec_criteria()}</dt>
                    <dd>
                      <Criteria spec={spec} />
                    </dd>
                  </div>
                ) : null}
                {spec.tasks.length ? (
                  <div>
                    <dt>{m.spec_tasks()}</dt>
                    <dd>
                      <ol className="spec-criteria">
                        {spec.tasks.map((task, i) => (
                          <li key={i}>{task}</li>
                        ))}
                      </ol>
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt>{m.work_branch()}</dt>
                  <dd className="mono">{spec.branch}</dd>
                </div>
                {spec.prNumber && spec.prUrl ? (
                  <div>
                    <dt>{m.work_delivery()}</dt>
                    <dd>
                      <a className="lnk" href={spec.prUrl} target="_blank" rel="noreferrer">
                        {m.spec_pr({ number: String(spec.prNumber) })}
                      </a>
                    </dd>
                  </div>
                ) : null}
                {delivered?.facts ? (
                  <div>
                    <dt>{m.work_facts()}</dt>
                    <dd>
                      <Facts delivery={delivered} />
                    </dd>
                  </div>
                ) : null}
                {checks ? (
                  <div>
                    <dt>{m.spec_ci()}</dt>
                    <dd>
                      <span className={`ci is-${checks.state}`}>
                        <i aria-hidden="true" />
                        {checks.state === 'none'
                          ? m.spec_ci_none()
                          : checks.state === 'pending'
                            ? m.spec_ci_pending()
                            : checks.state === 'success'
                              ? m.spec_ci_success()
                              : m.spec_ci_failure()}
                      </span>
                      {checks.url ? (
                        <>
                          {' '}
                          <a className="lnk" href={checks.url} target="_blank" rel="noreferrer">
                            {m.spec_ci_open()}
                          </a>
                        </>
                      ) : null}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {spec.failure ? (
                <p className="err" role="alert">
                  <Icon name="i-alert" />
                  <span>{specFailure(spec.failure)}</span>
                </p>
              ) : null}
              {problem ? (
                <p className="err" role="alert">
                  <Icon name="i-alert" />
                  <span>{problem}</span>
                </p>
              ) : null}

              <div className="acts">
                {spec.gate === 'validate' ? (
                  <button
                    type="button"
                    className="btn pri"
                    disabled={busy !== null}
                    onClick={() => decide('yes')}
                  >
                    {m.spec_validate()}
                  </button>
                ) : null}
                {spec.gate === 'review' ? (
                  <button
                    type="button"
                    className="btn pri"
                    disabled={busy !== null}
                    onClick={() => decide('yes')}
                  >
                    {m.spec_yes_staging()}
                  </button>
                ) : null}
                {spec.gate === 'review' ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={busy !== null}
                    onClick={() =>
                      act(`/v1/projects/${slug}/sandbox/preview`, { spec: spec.id }, 'preview')
                    }
                  >
                    <Icon name="i-eye" />
                    {m.now_preview()}
                  </button>
                ) : null}
                {spec.state === 'validated' ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={busy !== null}
                    onClick={() =>
                      act(
                        `/v1/specs/${spec.id}/independent`,
                        { independent: !spec.independent },
                        'independent',
                      )
                    }
                  >
                    {spec.independent ? m.spec_dependent() : m.spec_independent()}
                  </button>
                ) : null}
                {spec.state === 'validated' ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={busy !== null}
                    onClick={() => act(`/v1/specs/${spec.id}/first`, {}, 'first')}
                  >
                    {m.spec_first()}
                  </button>
                ) : null}
                {canAbandon && !confirmAbandon ? (
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={busy !== null}
                    onClick={() => setConfirmAbandon(true)}
                  >
                    {m.spec_abandon()}
                  </button>
                ) : null}
                {confirmAbandon ? (
                  <button
                    type="button"
                    className="btn danger"
                    disabled={busy !== null}
                    onClick={() => decide('abandon')}
                  >
                    {m.spec_abandon_confirm()}
                  </button>
                ) : null}
              </div>

              {canChange ? (
                <form
                  className="works-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void decide('change', change);
                  }}
                >
                  <div className="field">
                    <label htmlFor="spec-change">{m.spec_change_label()}</label>
                    <textarea
                      id="spec-change"
                      className="in-ta"
                      rows={3}
                      maxLength={8000}
                      value={change}
                      onChange={(event) => setChange(event.target.value)}
                    />
                  </div>
                  <div className="works-go">
                    <span className="sp" />
                    <button
                      type="submit"
                      className="btn"
                      disabled={busy !== null || change.trim().length < 3}
                    >
                      {m.spec_change()}
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          </section>

          {spec.lastWork?.summary ? (
            <section className="box" aria-labelledby="spec-summary">
              <header className="box-h">
                <h2 id="spec-summary">{m.work_summary()}</h2>
              </header>
              <div className="box-b">
                <Markdown className="work-summary" text={spec.lastWork.summary} />
              </div>
            </section>
          ) : null}

          <section className="box" aria-labelledby="spec-works">
            <header className="box-h">
              <h2 id="spec-works">{m.spec_works()}</h2>
            </header>
            <div className="box-b">
              {works.length ? (
                <ul className="projects works">
                  {works.map((work) => (
                    <li key={work.id}>
                      <a href={`/projects/${slug}/works/${work.id}`}>
                        <span className="projects-name">{dateTime(work.createdAt)}</span>
                        <span className={workStateClass(work.state as WorkState)}>
                          <i aria-hidden="true" />
                          {(WORK_STATE_LABEL[work.state as WorkState] ?? (() => work.state))()}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="st-note">{GATE_NOTE.queued()}</p>
              )}
            </div>
          </section>

          <section className="box" aria-labelledby="spec-decisions">
            <header className="box-h">
              <h2 id="spec-decisions">{m.spec_decisions()}</h2>
            </header>
            <div className="box-b">
              {decisions.length ? (
                <ol className="work-feed decisions-feed">
                  {decisions.map((d: SpecDetailResponse['decisions'][number], i: number) => (
                    <li
                      key={i}
                      className={
                        d.answer === 'abandon' ? 'wf-link is-down' : 'wf-tool is-completed'
                      }
                    >
                      <time dateTime={d.at}>{dateTime(d.at)}</time>
                      <i aria-hidden="true" />
                      <p>
                        <b>{DECISION_LABEL(d.gate, d.answer)}</b>
                        {d.comment ? <> {d.comment}</> : null}
                        <small>
                          {m.spec_decision_by({
                            actor: d.actor,
                            source:
                              d.source === 'assistant'
                                ? m.spec_source_assistant()
                                : m.spec_source_console(),
                          })}
                        </small>
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="st-note">{m.spec_decisions_empty()}</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </Shell>
  );
}

export type { SpecResponse };
