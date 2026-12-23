import { useEffect, useMemo, useState } from 'react';
import { BRANDS, Icon } from '@pono/design';
import type {
  ProjectSummary,
  SecretsResponse,
  ShotsResponse,
  SpecListResponse,
} from '@pono/contracts';
import { ProjectShot, type LatestShot } from '@/inbox/ProjectShot.tsx';
import { keyName } from '@/inbox/waiting.ts';
import * as m from '@/paraglide/messages.js';
import { RoadmapCard } from '@/roadmap/RoadmapCard.tsx';
import type { RoadmapRead } from '@/roadmap/useRoadmap.ts';
import { Score } from '@/specs/Criteria.tsx';
import { gateNote, needsPerson, SPEC_STATE_LABEL, specStateClass } from '@/specs/labels.ts';
import { RequestBox, type RequestDraft } from '@/specs/RequestBox.tsx';
import { usePreview } from '@/specs/usePreview.ts';
import { FeedLine, linesOf } from '@/works/Feed.tsx';
import { isLive, WORK_STATE_LABEL, workStateClass, type WorkState } from '@/works/labels.ts';
import { Shots } from '@/works/Shots.tsx';
import { shotsOf, useWork } from '@/works/useWork.ts';

type Spec = SpecListResponse['specs'][number];

/** The spec the agent works on, else the one whose application is worth seeing. */
export function specShown(specs: readonly Spec[]): Spec | null {
  const works = specs.filter((s) => s.lastWork);
  const latest = [...works].sort(
    (a, b) => Date.parse(b.lastWork!.createdAt) - Date.parse(a.lastWork!.createdAt),
  );
  return (
    latest.find((s) => isLive(s.lastWork!.state as WorkState)) ??
    works.find(needsPerson) ??
    latest[0] ??
    null
  );
}

/** The keys asked for (spec 021), read again when the work moves: a request shows without reload. */
function useAsked(slug: string, moved: number): string[] {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetch(`/v1/projects/${slug}/secrets`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<SecretsResponse>) : null))
      .catch(() => null)
      .then((read) => {
        if (alive && read) setNames([...new Set(read.requests.map((r) => r.name))]);
      });
    return () => {
      alive = false;
    };
  }, [slug, moved]);
  return names;
}

/** The project's latest image, when the work followed has none of its own. */
function useLatestShot(slug: string): LatestShot | undefined {
  const [shot, setShot] = useState<LatestShot>();
  useEffect(() => {
    let alive = true;
    fetch('/v1/me/shots', { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<ShotsResponse>) : null))
      .catch(() => null)
      .then((read) => {
        if (alive) setShot(read?.shots.find((s) => s.slug === slug));
      });
    return () => {
      alive = false;
    };
  }, [slug]);
  return shot;
}

/** From the idea to the application under test: where the project is (spec 038b). */
function Steps({
  project,
  specs,
  read,
}: Readonly<{ project: ProjectSummary; specs: readonly Spec[]; read: RoadmapRead }>) {
  const map = typeof read === 'object' ? read.roadmap : null;
  const kept = specs.filter((s) => s.state !== 'abandoned');
  const done = kept.filter((s) => s.state === 'on_staging').length;
  const waiting = kept.filter(needsPerson).length;
  const planned = Boolean(map?.specs.total) || kept.length > 0;
  const total = Math.max(map?.specs.total ?? 0, kept.length);
  const finished = planned && done === kept.length && (!map || map.specs.done === map.specs.total);
  const now = !planned ? 'plan' : finished ? 'test' : 'build';
  const steps = [
    {
      key: 'idea',
      label: m.step_idea(),
      note: project.idea ? m.step_idea_told() : m.step_idea_todo(),
      done: Boolean(project.idea) || planned,
    },
    {
      key: 'plan',
      label: m.step_plan(),
      note: map
        ? m.step_plan_size({ phases: String(map.phases.length), specs: String(map.specs.total) })
        : read === 'loading'
          ? '…'
          : m.step_plan_none(),
      done: planned,
    },
    {
      key: 'build',
      label: m.step_build(),
      note: waiting
        ? m.step_build_waiting({ count: String(waiting) })
        : m.step_build_done({ done: String(done), total: String(total) }),
      done: finished,
    },
    {
      key: 'test',
      label: m.step_test(),
      note: done ? m.step_test_kept({ count: String(done) }) : m.step_test_none(),
      done: false,
    },
  ];
  return (
    <ol className="steps-x" aria-label={m.steps_label()}>
      {steps.map((step) => (
        <li
          key={step.key}
          className={step.key === now ? 'now' : step.done ? undefined : 'todo'}
          aria-current={step.key === now ? 'step' : undefined}
        >
          <Icon name={step.done ? 'i-check' : step.key === now ? 'i-eye' : 'i-minus'} />
          <span>
            <b>{step.label}</b>
            <small>{step.note}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Where the project is, the application in images, and the one thing to do now (spec 038b). */
export function Overview({
  project,
  list,
  read,
  draft,
  onDraft,
  test,
}: Readonly<{
  project: ProjectSummary;
  list: SpecListResponse;
  read: RoadmapRead;
  draft: RequestDraft;
  onDraft: (next: RequestDraft) => void;
  /** Where the test release answers. */
  test: string | null;
}>) {
  const slug = project.slug;
  const mine = list.specs.filter(needsPerson);
  const next = mine[0] ?? null;
  const shown = specShown(list.specs);
  const detail = useWork(shown?.lastWork?.id ?? null);
  const asked = useAsked(slug, detail?.items.length ?? 0);
  const latest = useLatestShot(slug);
  const preview = usePreview(slug);
  const live = detail ? isLive(detail.work.state) : false;
  const shots = useMemo(() => shotsOf(detail), [detail]);
  const lines = useMemo(
    () =>
      detail && live
        ? linesOf(detail.items)
            .filter((line) => line.kind === 'message' || line.kind === 'tool')
            .slice(-4)
        : [],
    [detail, live],
  );
  const ready = useMemo(() => new Set(detail?.captures ?? []), [detail?.captures]);
  const canPreview = shown && (live || shown.gate === 'review');
  const brand = shown ? BRANDS[shown.agent]! : null;
  const workState = detail?.work.state ?? (shown?.lastWork?.state as WorkState | undefined);

  return (
    <>
      {project.idea ? <p className="msg">{project.idea}</p> : null}
      <Steps project={project} specs={list.specs} read={read} />
      <div className="g-main">
        <section className="box" aria-labelledby="app-h">
          <header className="box-h">
            <h2 id="app-h">{m.overview_app()}</h2>
            <span className="sp" />
            {test ? (
              <a className="btn ghost" href={test} target="_blank" rel="noreferrer">
                <Icon name="i-eye" />
                {m.release_open_test()}
              </a>
            ) : null}
            {canPreview ? (
              <button
                type="button"
                className="btn ghost"
                disabled={preview.busy}
                onClick={() => void preview.open(shown.id)}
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
            {shots.length || !latest ? (
              <Shots
                workId={detail?.work.id ?? null}
                shots={shots}
                empty={live ? m.now_no_capture_live() : m.overview_no_image()}
              />
            ) : (
              <ProjectShot shot={latest} name={project.name} />
            )}
          </div>
        </section>

        <div className="stack first-ph">
          <section className="box" aria-labelledby="mine-h">
            <header className="box-h">
              <h2 id="mine-h">{m.overview_decide()}</h2>
              <span className="sp" />
              {next ? (
                <span className={specStateClass(next.state)}>
                  <i aria-hidden="true" />
                  {next.gate === 'stuck' ? m.inbox_kind_stuck() : SPEC_STATE_LABEL[next.state]()}
                </span>
              ) : null}
            </header>
            <div className="box-b stack dec">
              {asked.length ? (
                <p className="now-asked" role="status">
                  <Icon name="i-shield" />
                  <span>
                    {m.now_secrets_asked({ names: asked.map((n) => keyName(n) ?? n).join(', ') })}{' '}
                    <a href={`/projects/${slug}?tab=tools&view=secrets`}>{m.now_secrets_give()}</a>
                  </span>
                </p>
              ) : null}
              {next ? (
                <>
                  <h3>
                    <span className="mono spec-no">{next.number}</span> {next.title}
                  </h3>
                  <Score spec={next} />
                  <p className="msg">{gateNote(next)}</p>
                  <div className="acts">
                    <a className="btn pri" href={`/projects/${slug}/specs/${next.id}`}>
                      {next.gate === 'validate' ? m.overview_read() : m.overview_review()}
                    </a>
                  </div>
                  {mine.length > 1 ? (
                    <p className="st-note">
                      {m.overview_then({
                        numbers: mine
                          .slice(1, 6)
                          .map((s) => s.number)
                          .join(', '),
                      })}
                    </p>
                  ) : null}
                </>
              ) : asked.length ? null : (
                <p className="msg">{m.overview_none()}</p>
              )}
            </div>
          </section>

          <RequestBox
            id="overview-request"
            slug={slug}
            agents={list.agents}
            draft={draft}
            onDraft={onDraft}
          />

          {shown?.lastWork && brand && workState ? (
            <section className="box" aria-labelledby="agent-h">
              <header className="box-h">
                <h2 id="agent-h">{m.overview_agent()}</h2>
                <span className="sp" />
                <span className="works-agent">
                  <Icon name={brand.icon} />
                  {brand.name}
                </span>
              </header>
              <div className="box-b stack">
                <p>
                  <a className="lnk" href={`/projects/${slug}/specs/${shown.id}`}>
                    {shown.number} {shown.title}
                  </a>
                </p>
                <span className={workStateClass(workState)}>
                  {live ? <span className="live" aria-hidden="true" /> : <i aria-hidden="true" />}
                  {WORK_STATE_LABEL[workState]()}
                </span>
                {lines.length && detail ? (
                  <ol className="work-feed feed-mini" aria-live="polite">
                    {lines.map((line) => (
                      <FeedLine key={line.key} line={line} workId={detail.work.id} ready={ready} />
                    ))}
                  </ol>
                ) : null}
                <a className="lnk" href={`/projects/${slug}/works/${shown.lastWork.id}`}>
                  {m.now_full_feed()}
                </a>
              </div>
            </section>
          ) : null}

          <RoadmapCard slug={slug} read={read} />
        </div>
      </div>
    </>
  );
}
