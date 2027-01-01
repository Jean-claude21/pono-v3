import { useEffect, useMemo, useRef, useState } from 'react';
import { BRANDS, Icon } from '@pono/design';
import type {
  LiveReleasesResponse,
  ProjectSummary,
  SecretsResponse,
  SpecListResponse,
  WorkDetailResponse,
} from '@pono/contracts';
import { longDay } from '@/board/labels.ts';
import { GoalLoop, Guards, runningGoal, TryChoice } from '@/improve/GoalLoop.tsx';
import { GoalHead } from '@/improve/GoalHead.tsx';
import { FIGURES, Figures, FiguresDetail, GoalWork, useGoals } from '@/improve/ImprovePane.tsx';
import { InstructionList } from '@/instructions/InstructionList.tsx';
import { SayBar } from '@/instructions/SayBar.tsx';
import { useInstructions } from '@/instructions/useInstructions.ts';
import { keyName } from '@/inbox/waiting.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import type { Releases } from '@/releases/useReleases.ts';
import { Fold } from '@/shell/Fold.tsx';
import { StyleCard } from '@/start/StyleCard.tsx';
import { stepsOf, type StepKey } from './steps.ts';
import { RoadmapCard } from '@/roadmap/RoadmapCard.tsx';
import type { RoadmapRead } from '@/roadmap/useRoadmap.ts';
import { Score } from '@/specs/Criteria.tsx';
import { gateNote, needsPerson, SPEC_STATE_LABEL, specStateClass } from '@/specs/labels.ts';
import { RequestBox, type RequestDraft } from '@/specs/RequestBox.tsx';
import { FeedLine, linesOf } from '@/works/Feed.tsx';
import { isLive, WORK_STATE_LABEL, workStateClass, type WorkState } from '@/works/labels.ts';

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

/** From the idea to the application its visitors use: where the project is (specs 038b, 054). */
function Steps({
  project,
  specs,
  read,
  live,
  test,
}: Readonly<{
  project: ProjectSummary;
  specs: readonly Spec[];
  read: RoadmapRead;
  live: LiveReleasesResponse | null;
  test: string | null;
}>) {
  const map = typeof read === 'object' ? read.roadmap : null;
  const some = specs.filter((s) => s.state !== 'abandoned');
  const kept = some.filter((s) => s.state === 'on_staging').length;
  const doing = some.filter((s) => s.lastWork && isLive(s.lastWork.state as WorkState));
  const waiting = some.filter(needsPerson).length;
  const planned = Boolean(map?.specs.total) || some.length > 0;
  const online = live?.releases.find((release) => release.state === 'live');
  const at = stepsOf({
    told: Boolean(project.idea),
    planned,
    doing: doing.length,
    waiting,
    kept,
    finished: planned && kept === some.length && (!map || map.specs.done === map.specs.total),
    online: Boolean(online),
    tested: Boolean(test),
  });
  const said: [StepKey, string, string][] = [
    ['idea', m.step_idea(), at.idea.is === 'did' ? m.step_idea_told() : m.step_idea_todo()],
    [
      'plan',
      m.step_plan(),
      map?.phases.length
        ? m.step_plan_size({ phases: String(map.phases.length), specs: String(map.specs.total) })
        : read === 'loading'
          ? '…'
          : some.length
            ? m.step_plan_none_specs({ count: String(some.length) })
            : m.step_plan_none(),
    ],
    [
      'build',
      m.step_build(),
      doing.length
        ? m.step_build_doing({ numbers: doing.map((s) => s.number).join(', ') })
        : waiting
          ? m.step_build_waiting({ count: String(waiting) })
          : m.step_build_done({
              done: String(kept),
              total: String(Math.max(map?.specs.total ?? 0, some.length)),
            }),
    ],
    [
      'test',
      m.step_test(),
      kept
        ? m.step_test_kept({ count: String(kept) })
        : at.test.is === 'did'
          ? m.step_test_start()
          : m.step_test_none(),
    ],
    [
      'live',
      m.step_live(),
      online ? m.step_live_at({ date: longDay(online.at) }) : m.step_live_none(),
    ],
  ];
  return (
    <ol className="steps-x s5" aria-label={m.steps_label()}>
      {said.map(([key, label, note]) => (
        <li
          key={key}
          className={at[key].is === 'did' ? undefined : at[key].is}
          aria-current={at[key].is === 'now' ? 'step' : undefined}
        >
          <Icon name={at[key].icon} />
          <span>
            <b>{label}</b>
            <small>{note}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * What the project aims at, where it stands, and the one thing to do now (specs 038b, 054, 071).
 * Without a goal it is never empty: the steps, and the sentence that sets one.
 */
export function GoalPane({
  project,
  told,
  aim,
  list,
  read,
  draft,
  onDraft,
  test,
  releases,
  shown,
  detail,
  on,
  view,
  onView,
}: Readonly<{
  project: ProjectSummary;
  /** Told in the conversation (spec 072): a mockup comes first. */
  told: boolean;
  /** The goal planned, before the application is online. */
  aim: { fr: string; en: string } | null;
  list: SpecListResponse;
  read: RoadmapRead;
  draft: RequestDraft;
  onDraft: (next: RequestDraft) => void;
  /** Where the test release answers. */
  test: string | null;
  releases: Releases;
  /** The spec followed, and its work. */
  shown: Spec | null;
  detail: WorkDetailResponse | null;
  /** Somebody looks at it now: the figures are read only then. */
  on: boolean;
  view: string | undefined;
  onView: (view: string | undefined) => void;
}>) {
  const slug = project.slug;
  const mine = list.specs.filter(needsPerson);
  const next = mine[0] ?? null;
  const asked = useAsked(slug, detail?.items.length ?? 0);
  const goals = useGoals(slug, on, releases);
  const goal = runningGoal(goals.read);
  const choice = goal?.waits === 'choice' ? goal : null;
  const instructions = useInstructions(slug, on, releases.read);
  const [said, setSaid] = useState<string | null>(null);
  const live = detail ? isLive(detail.work.state) : false;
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
  const brand = shown ? BRANDS[shown.agent]! : null;
  const workState = detail?.work.state ?? (shown?.lastWork?.state as WorkState | undefined);
  const figures = useRef<HTMLButtonElement>(null);
  const came = useRef(false);
  const detailed = view === FIGURES;
  useEffect(() => {
    if (!detailed && came.current) figures.current?.focus();
    came.current = detailed;
  }, [detailed]);

  // Not online, or online with no goal under way; while it is being read, nothing is announced.
  const offline =
    releases.read !== null && (!releases.read.hosting || releases.signals?.live === false);
  const toCome = offline || (goals.read !== null && goals.read.goals.every((g) => g.outcome));

  if (detailed && releases.signals?.live !== false)
    return (
      <FiguresDetail slug={slug} on={on} releases={releases} onBack={() => onView(undefined)} />
    );
  return (
    <>
      <GoalHead read={goals.read} />
      {aim && toCome ? (
        <p className="msg">
          <b>{m.start_expected({ name: aim[getLocale()] })}</b> {m.start_expected_note()}
        </p>
      ) : null}
      {project.idea ? <p className="msg">{project.idea}</p> : null}
      <Steps project={project} specs={list.specs} read={read} live={releases.live} test={test} />
      {told && !list.specs.length ? <StyleCard slug={slug} /> : null}
      <div className="g-main">
        <div className="stack">
          <section className="box" aria-labelledby="mine-h">
            <header className="box-h">
              <h2 id="mine-h">{m.overview_decide()}</h2>
              <span className="sp" />
              {next && !choice ? (
                <span className={next.gate === 'stuck' ? 'state bad' : specStateClass(next.state)}>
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
              {choice ? <TryChoice slug={slug} goal={choice} load={goals.load} /> : null}
              {next ? (
                <>
                  <h3>
                    <span className="mono spec-no tech">{next.number}</span> {next.title}
                  </h3>
                  <Score spec={next} />
                  <p className="msg">{gateNote(next)}</p>
                  <div className="acts">
                    <a
                      className={choice ? 'btn' : 'btn pri'}
                      href={`/projects/${slug}/specs/${next.id}`}
                    >
                      {next.gate === 'validate' ? m.overview_read() : m.overview_review()}
                    </a>
                  </div>
                  {mine.length > 1 ? (
                    <p className="st-note tech">
                      {m.overview_then({
                        numbers: mine
                          .slice(1, 6)
                          .map((s) => s.number)
                          .join(', '),
                      })}
                    </p>
                  ) : null}
                </>
              ) : asked.length || choice ? null : (
                <p className="msg">{m.overview_none()}</p>
              )}
            </div>
          </section>

          {live && shown?.lastWork && brand && workState ? (
            <section className="box" aria-labelledby="agent-h">
              <header className="box-h">
                <h2 id="agent-h">{m.overview_now()}</h2>
                <span className="sp" />
                <span className="works-agent">
                  <Icon name={brand.icon} />
                  {brand.name}
                </span>
                <Fold id="goal.agent" title={m.overview_now()} />
              </header>
              <div className="box-b stack">
                <p>
                  <a className="lnk" href={`/projects/${slug}/specs/${shown.id}`}>
                    <span className="tech">{shown.number} </span>
                    {shown.title}
                  </a>
                </p>
                <span className={workStateClass(workState)}>
                  <span className="live" aria-hidden="true" />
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

          {goal && goal.level !== 'signal' ? <GoalLoop goal={goal} /> : null}
          <GoalWork slug={slug} on={on} goals={goals} releases={releases} />
          <InstructionList slug={slug} all={instructions} onOpen={setSaid} />
        </div>

        <div className="stack">
          <RequestBox
            id="overview-request"
            slug={slug}
            agents={list.agents}
            draft={draft}
            onDraft={onDraft}
          />
          {goal ? <Guards goal={goal} /> : null}
          {releases.signals?.live ? (
            <Figures ref={figures} read={goals.read} onDetail={() => onView(FIGURES)} />
          ) : null}
          <RoadmapCard slug={slug} read={read} />
        </div>
      </div>
      <SayBar
        slug={slug}
        all={instructions}
        open={instructions.list?.find((i) => i.id === said) ?? null}
        onOpen={setSaid}
      />
    </>
  );
}
