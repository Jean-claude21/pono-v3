import { useEffect, useMemo, useRef, useState } from 'react';
import { createFileRoute, notFound, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { BRANDS, Icon } from '@pono/design';
import type { SpecDetailResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { NextDecision, useAfter } from '@/inbox/NextDecision.tsx';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';
import { Markdown } from '@/works/Markdown.tsx';
import { Facts } from '@/works/Facts.tsx';
import { Criteria, Score } from '@/specs/Criteria.tsx';
import { LoopNote, Passes } from '@/specs/Passes.tsx';
import { seriousOf, StepResults } from '@/specs/Steps.tsx';
import { Review } from '@/specs/Review.tsx';
import { answersOf, notedText, useDecision, type Answer } from '@/specs/useDecision.ts';
import { useSpecMoves } from '@/specs/useSpecMoves.ts';
import { usePreview } from '@/specs/usePreview.ts';
import { FeedLine, linesOf } from '@/works/Feed.tsx';
import { Shots } from '@/works/Shots.tsx';
import { spoken } from '@/works/spoken.ts';
import { shownWork } from '@/works/shown.ts';
import { shotsOf, useWork } from '@/works/useWork.ts';
import {
  dateTime,
  isLive,
  WORK_STATE_LABEL,
  workStateClass,
  type WorkState,
} from '@/works/labels.ts';
import {
  decisionLabel,
  GATE_NOTE,
  gateNote,
  needsPerson,
  SPEC_STATE_LABEL,
  specFailure,
  specStateClass,
  type SpecState,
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
  validateSearch: pageSearch,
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

/** What a spec waits for when nothing is asked of the person. */
const STATE_NOTE: Partial<Record<SpecState, () => string>> = {
  in_progress: m.spec_note_in_progress,
  on_staging: m.spec_note_on_staging,
  abandoned: m.spec_note_abandoned,
};

function SpecPage() {
  const { viewer } = Route.useRouteContext();
  const { spec, works, decisions, checks } = Route.useLoaderData();
  const at = usePageSearch(Route.useSearch());
  const slug = spec.projectSlug;
  const path = `/projects/${slug}/specs/${spec.id}`;
  const shown = shownWork(works);
  const sent = works.find((work) => work.id === shown)?.delivery;
  const delivered = sent?.state === 'pushed' ? sent : null;
  const router = useRouter();
  const preview = usePreview(slug);
  const word = useDecision(spec.id, () => router.invalidate());
  const { act, busy, problem, setProblem } = word;
  useSpecMoves(spec.id, spec.state === 'in_progress' || spec.state === 'to_review', () =>
    router.invalidate(),
  );
  const [changing, setChanging] = useState(false);
  const [change, setChange] = useState('');
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [answered, setAnswered] = useState<Answer | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const detail = useWork(shown);
  const live = detail ? isLive(detail.work.state) : false;
  const shots = useMemo(() => shotsOf(detail), [detail]);
  const ready = useMemo(() => new Set(detail?.captures ?? []), [detail?.captures]);
  const lines = useMemo(
    () => (detail && live ? linesOf(detail.items).slice(-6) : []),
    [detail, live],
  );
  // Taken only when nothing waits any more: a « yes » that met a conflict shows the conflict.
  const taken = answered !== null && !needsPerson(spec) && !spec.failure;
  const after = useAfter(taken, slug, path);

  // Another spec opened from here starts clean.
  useEffect(() => {
    setAnswered(null);
    setChanging(false);
    setChange('');
    setProblem(null);
    setConfirmAbandon(false);
  }, [spec.id]);
  useEffect(() => {
    if (!changing) return;
    field.current?.focus();
    field.current?.scrollIntoView({ block: 'center' });
  }, [changing]);

  async function decide(answer: Answer, comment?: string) {
    setAnswered(null);
    const taken = await word.decide(answer, comment);
    setConfirmAbandon(false);
    if (!taken) return;
    setAnswered(answer);
    setChanging(false);
    setChange('');
  }

  const brand = BRANDS[spec.agent]!;
  const { canYes, canChange, changeFirst, doubts } = answersOf(spec);
  const serious = seriousOf(spec);
  const failing = doubts.length + serious.length > 0 && canChange;
  const canAbandon = spec.state !== 'on_staging' && spec.state !== 'abandoned';
  const built = spec.lastWork !== null;

  const items: PageTab[] = built
    ? [
        { key: 'see', label: m.spec_tab_see() },
        { key: 'checks', label: m.spec_tab_checks(), count: doubts.length + serious.length },
        { key: 'request', label: m.spec_request() },
        { key: 'report', label: m.spec_tab_report() },
        { key: 'details', label: m.spec_tab_details() },
      ]
    : [
        { key: 'build', label: m.spec_tab_build() },
        { key: 'details', label: m.spec_tab_details() },
      ];
  const tab = tabOf(at.tab, items);

  const answers =
    canChange && !changing ? (
      <>
        {canYes ? (
          <button
            type="button"
            className={changeFirst ? 'btn' : 'btn pri'}
            disabled={busy}
            onClick={() => void decide('yes')}
          >
            {spec.gate === 'validate' ? m.spec_validate() : m.spec_yes_staging()}
          </button>
        ) : null}
        <button
          type="button"
          className={changeFirst ? 'btn pri' : 'btn'}
          disabled={busy}
          onClick={() => setChanging(true)}
        >
          {m.spec_change_open()}
        </button>
      </>
    ) : null;

  const request = (
    <section className="box" aria-labelledby="spec-request">
      <header className="box-h">
        <h2 id="spec-request">{built ? m.spec_request() : m.spec_tab_build()}</h2>
        <span className="sp" />
        <span className="works-agent">
          <Icon name={brand.icon} />
          {brand.name}
        </span>
      </header>
      <div className="box-b stack">
        <p className="work-request">{spec.request}</p>
        {spec.tasks.length ? (
          <>
            <h3 className="sub-h">{m.spec_tasks()}</h3>
            <ol className="spec-criteria">
              {spec.tasks.map((task, i) => (
                <li key={i}>{task}</li>
              ))}
            </ol>
          </>
        ) : null}
      </div>
    </section>
  );
  const criteria = (
    <section className="stack" aria-labelledby="spec-criteria">
      <h2 id="spec-criteria" className="sub-h">
        {m.spec_criteria()}
      </h2>
      {spec.verdict?.state === 'done' ? <p className="st-note">{m.spec_checks_note()}</p> : null}
      {spec.criteria.length ? (
        <Criteria spec={spec} />
      ) : (
        <p className="st-note">{m.spec_criteria_none()}</p>
      )}
    </section>
  );

  const decision = (
    <section className="box" aria-labelledby="spec-decision">
      <header className="box-h">
        <h2 id="spec-decision">{taken ? m.spec_noted() : m.spec_your_word()}</h2>
      </header>
      <div className="box-b stack dec">
        {taken ? (
          <div role="status" className="stack">
            <p className="msg">{notedText(answered, spec)}</p>
            <NextDecision after={after} />
          </div>
        ) : (
          <>
            <Score spec={spec} />
            <LoopNote spec={spec} />
            {failing ? (
              <ul className="see">
                {serious.slice(0, 3).map((finding) => (
                  <li key={finding.title} className="ko">
                    <Icon name="i-alert" />
                    <span>{finding.title}</span>
                  </li>
                ))}
                {doubts.slice(0, 3).map((item) => (
                  <li key={item.criterion} className={item.verdict === 'fail' ? 'ko' : undefined}>
                    <Icon name="i-alert" />
                    <span>{spec.criteria[item.criterion - 1]}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {failing ? (
              <button type="button" className="lnk" onClick={() => at.go({ tab: 'checks' })}>
                {m.spec_see_checks()}
              </button>
            ) : null}
            <p className="msg">
              {gateNote(spec) ??
                (spec.state === 'on_staging' && decisions.at(-1)?.source === 'pono'
                  ? m.spec_note_test_pono()
                  : STATE_NOTE[spec.state]?.()) ??
                null}
            </p>
          </>
        )}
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
        {answers ? <div className="acts yes">{answers}</div> : null}
        {canChange && changing ? (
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
                ref={field}
                id="spec-change"
                className="in-ta"
                rows={3}
                maxLength={8000}
                value={change}
                onChange={(event) => setChange(event.target.value)}
              />
            </div>
            <div className="acts">
              <button type="submit" className="btn pri" disabled={busy || change.trim().length < 3}>
                {spec.gate === 'validate' ? m.spec_change_build() : m.spec_change()}
              </button>
              <button type="button" className="btn" onClick={() => setChanging(false)}>
                {m.agents_cancel()}
              </button>
            </div>
          </form>
        ) : null}
        {spec.state === 'validated' ? (
          <div className="acts">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void act('independent', { independent: !spec.independent })}
            >
              {spec.independent ? m.spec_dependent() : m.spec_independent()}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void act('first', {})}
            >
              {m.spec_first()}
            </button>
          </div>
        ) : null}
        {canAbandon && !taken ? (
          <div className="acts quiet">
            {confirmAbandon ? (
              <>
                <button
                  type="button"
                  className="btn danger"
                  disabled={busy}
                  onClick={() => void decide('abandon')}
                >
                  {m.spec_abandon_confirm()}
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setConfirmAbandon(false)}
                >
                  {m.agents_cancel()}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn ghost"
                disabled={busy}
                onClick={() => setConfirmAbandon(true)}
              >
                {m.spec_abandon()}
              </button>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );

  return (
    <Shell
      title={`${spec.number} ${spec.title}`}
      current="/projects"
      viewer={viewer}
      crumb={{ label: slug, href: `/projects/${slug}?tab=work` }}
      slug={slug}
      state={
        <span className={specStateClass(spec.state)}>
          <i aria-hidden="true" />
          {SPEC_STATE_LABEL[spec.state]()}
        </span>
      }
      tabs={{ items, current: tab, onSelect: (key) => at.go({ tab: key }) }}
      stick={
        answers ??
        (taken && after?.next ? (
          <a className="btn pri" href={after.next.path}>
            {m.next_open()}
          </a>
        ) : undefined)
      }
    >
      <div className="g-main">
        <div className="g-col">
          {built ? (
            <>
              <Pane on={tab === 'see'}>
                <section className="box" aria-labelledby="see-h">
                  <header className="box-h">
                    <h2 id="see-h">{m.overview_app()}</h2>
                    <span className="sp" />
                    {live ? (
                      <span className="state">
                        <span className="live" aria-hidden="true" />
                        {m.work_live()}
                      </span>
                    ) : null}
                    {live || spec.gate === 'review' ? (
                      <button
                        type="button"
                        className="btn ghost"
                        disabled={preview.busy}
                        onClick={() => void preview.open(spec.id)}
                      >
                        <Icon name="i-eye" />
                        {m.now_preview()}
                      </button>
                    ) : null}
                  </header>
                  <div className="box-b stack app-big">
                    {preview.problem ? (
                      <p className="err" role="alert">
                        <Icon name="i-alert" />
                        <span>{preview.problem}</span>
                      </p>
                    ) : null}
                    <Shots
                      workId={detail?.work.id ?? null}
                      shots={shots}
                      empty={live ? m.now_no_capture_live() : m.now_no_capture()}
                    />
                    {lines.length && detail ? (
                      <ol className="work-feed feed-mini" aria-live="polite">
                        {lines.map((line) => (
                          <FeedLine
                            key={line.key}
                            line={line}
                            workId={detail.work.id}
                            ready={ready}
                          />
                        ))}
                      </ol>
                    ) : null}
                    <a className="lnk" href={`/projects/${slug}/works/${spec.lastWork!.id}`}>
                      {m.now_full_feed()}
                    </a>
                  </div>
                </section>
              </Pane>
              <Pane on={tab === 'checks'}>
                {criteria}
                <StepResults spec={spec} />
                <Passes spec={spec} />
              </Pane>
              <Pane on={tab === 'request'}>{request}</Pane>
              <Pane on={tab === 'report'}>
                {spec.review ? (
                  <section className="box" aria-labelledby="spec-review">
                    <header className="box-h">
                      <h2 id="spec-review">{m.review_title()}</h2>
                    </header>
                    <div className="box-b msg">
                      <Review slug={slug} review={spec.review} />
                    </div>
                  </section>
                ) : null}
                {spec.lastWork?.summary ? (
                  <section className="box" aria-labelledby="spec-summary">
                    <header className="box-h">
                      <h2 id="spec-summary">{m.work_summary()}</h2>
                    </header>
                    <div className="box-b">
                      <Markdown className="work-summary" text={spoken(spec.lastWork.summary)} />
                    </div>
                  </section>
                ) : spec.review ? null : (
                  <p className="box pg-empty">{m.spec_report_none()}</p>
                )}
              </Pane>
            </>
          ) : (
            <Pane on={tab === 'build'}>
              {request}
              {criteria}
            </Pane>
          )}
          <Pane on={tab === 'details'}>
            <section className="box" aria-labelledby="spec-facts">
              <header className="box-h">
                <h2 id="spec-facts">{m.spec_tab_details()}</h2>
              </header>
              <dl className="box-b sheet">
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
                              : checks.state === 'not_started'
                                ? m.spec_ci_not_started()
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
            </section>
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
                          <b>{decisionLabel(d.gate, d.answer, d.source)}</b>
                          {d.comment ? <> {d.comment}</> : null}
                          <small>
                            {d.source === 'pono'
                              ? m.spec_decision_by_pono()
                              : m.spec_decision_by({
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
          </Pane>
        </div>
        <div className="stack first-ph dec-side">{decision}</div>
      </div>
    </Shell>
  );
}
