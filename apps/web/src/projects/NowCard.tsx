import { useEffect, useMemo, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { BRANDS, Icon } from '@pono/design';
import type {
  SecretsResponse,
  SpecListResponse,
  WorkDetailResponse,
  WorkItemResponse,
} from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { VerdictLine } from '@/specs/Criteria.tsx';
import { gateNote, SPEC_STATE_LABEL, specStateClass } from '@/specs/labels.ts';
import { FeedLine, linesOf } from '@/works/Feed.tsx';
import { clock, isLive, workProblem } from '@/works/labels.ts';

type Spec = SpecListResponse['specs'][number];

/** The spec the person cares about now: one waiting for their word, else the one being built. */
export function specNow(specs: readonly Spec[]): Spec | null {
  return (
    specs.find((s) => s.gate === 'review' || s.gate === 'stuck' || s.gate === 'validate') ??
    // The one being built, before one whose request waits for the agent (038).
    specs.find((s) => s.state === 'in_progress' && !s.gate) ??
    specs.find((s) => s.state === 'in_progress') ??
    null
  );
}

/** The latest work of the spec, followed live while it runs (the same stream as the work page). */
function useWork(workId: string | null) {
  const [detail, setDetail] = useState<WorkDetailResponse | null>(null);
  useEffect(() => {
    setDetail(null);
    if (!workId) return;
    let closed = false;
    let source: EventSource | null = null;
    void fetch(`/v1/works/${workId}`, { credentials: 'same-origin' })
      .then((response) => (response.ok ? (response.json() as Promise<WorkDetailResponse>) : null))
      .then((loaded) => {
        if (closed || !loaded) return;
        setDetail(loaded);
        if (!isLive(loaded.work.state)) return;
        source = new EventSource(`/v1/works/${workId}/stream`);
        source.addEventListener('item', (event) => {
          const item = JSON.parse((event as MessageEvent<string>).data) as WorkItemResponse;
          setDetail((d) =>
            d && !d.items.some((i) => i.seq === item.seq)
              ? { ...d, items: [...d.items, item].sort((a, b) => a.seq - b.seq) }
              : d,
          );
        });
        source.addEventListener('capture', (event) => {
          const { key } = JSON.parse((event as MessageEvent<string>).data) as { key: string };
          setDetail((d) =>
            d && !d.captures.includes(key) ? { ...d, captures: [...d.captures, key] } : d,
          );
        });
        source.addEventListener('work', (event) => {
          const work = JSON.parse(
            (event as MessageEvent<string>).data,
          ) as WorkDetailResponse['work'];
          setDetail((d) => (d ? { ...d, work } : d));
          if (!isLive(work.state)) source?.close();
        });
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      source?.close();
    };
  }, [workId]);
  return detail;
}

/**
 * « Now » (spec 020): what the agent is doing or what waits for the person, on the project page:
 * the latest capture large, the live feed, and the decision in place. Shown only when a spec is
 * being built or waits for the person.
 */
/**
 * The secrets the agent or the assistant asked for (spec 021), read again when the work moves: a
 * request made during the work shows up without reloading.
 */
function useAsked(slug: string, moved: number): string[] {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetch(`/v1/projects/${slug}/secrets`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<SecretsResponse>) : null))
      .catch(() => null)
      .then((read) => {
        if (alive && read) setNames(read.requests.map((r) => r.name));
      });
    return () => {
      alive = false;
    };
  }, [slug, moved]);
  return names;
}

export function NowCard({ slug, specs }: Readonly<{ slug: string; specs: readonly Spec[] }>) {
  const spec = specNow(specs);
  const detail = useWork(spec?.lastWork?.id ?? null);
  const asked = useAsked(slug, detail?.items.length ?? 0);
  const router = useRouter();
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | string>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [change, setChange] = useState('');

  const ready = useMemo(() => new Set(detail?.captures ?? []), [detail?.captures]);
  const shots = useMemo(
    () =>
      (detail?.items ?? []).flatMap(({ at, item }) =>
        item.kind === 'step' && ready.has(item.key) ? [{ key: item.key, text: item.text, at }] : [],
      ),
    [detail?.items, ready],
  );
  const live = detail ? isLive(detail.work.state) : false;
  // The steps are the captures above; thoughts and rule notes stay on the work page: the compact
  // feed keeps the agent's words and commands.
  const lines = useMemo(
    () =>
      detail
        ? linesOf(detail.items, live ? null : detail.work.summary)
            .filter((line) => line.kind === 'message' || line.kind === 'tool')
            .slice(-4)
        : [],
    [detail, live],
  );

  if (!spec) return null;
  const main = shots.find((s) => s.key === shown) ?? shots[shots.length - 1] ?? null;
  const workId = detail?.work.id ?? null;
  // With several specs open, the one being built is not always the one to read (038).
  const building = specs.find((s) => s.id !== spec.id && s.state === 'in_progress' && !s.gate);
  const canChange = spec.gate === 'review' || spec.gate === 'stuck';

  async function act(path: string, body: unknown, what: string) {
    setBusy(what);
    setProblem(null);
    // Opened before the request, so the browser lets the preview tab through.
    const tab = what === 'preview' ? window.open('', '_blank') : null;
    const response = await sendJson('POST', path, body).catch(() => null);
    setBusy(null);
    if (!response) {
      tab?.close();
      return setProblem(m.error_network());
    }
    const answer = (await response.json().catch(() => null)) as {
      url?: string;
      error?: { code?: string };
    } | null;
    if (!response.ok) {
      tab?.close();
      return setProblem(
        answer?.error?.code === 'decision_not_allowed'
          ? m.specs_error_not_allowed()
          : workProblem(answer?.error?.code),
      );
    }
    if (what === 'preview' && answer?.url) {
      if (tab) tab.location.href = answer.url;
      else window.location.href = answer.url;
      return;
    }
    setChange('');
    await router.invalidate();
  }
  const decide = (answer: string, comment?: string) =>
    act(`/v1/specs/${spec.id}/decide`, { answer, ...(comment ? { comment } : {}) }, answer);
  const brand = BRANDS[spec.agent]!;

  return (
    <section className="box now" aria-labelledby="now-title">
      <header className="box-h">
        <h2 id="now-title">{m.now_title()}</h2>
        <span className="sp" />
        <span className={specStateClass(spec.state)}>
          <i aria-hidden="true" />
          {SPEC_STATE_LABEL[spec.state]()}
        </span>
      </header>
      <div className="box-b now-b">
        <div className="now-head">
          <a className="now-spec" href={`/projects/${slug}/specs/${spec.id}`}>
            <span className="mono spec-no">{spec.number}</span> {spec.title}
          </a>
          <span className="works-agent">
            <Icon name={brand.icon} />
            {brand.name}
          </span>
        </div>
        {gateNote(spec) ? <p className="msg">{gateNote(spec)}</p> : null}
        {building ? (
          <p className="now-also" role="status">
            <span className="live" aria-hidden="true" />
            <span>
              {m.now_also_working()}{' '}
              <a href={`/projects/${slug}/specs/${building.id}`}>
                <span className="mono spec-no">{building.number}</span> {building.title}
              </a>
            </span>
          </p>
        ) : null}
        {asked.length ? (
          <p className="now-asked" role="status">
            <Icon name="i-shield" />
            <span>
              {m.now_secrets_asked({ names: asked.join(', ') })}{' '}
              <a href="#secrets">{m.now_secrets_give()}</a>
            </span>
          </p>
        ) : null}

        {!spec.lastWork ? (
          <dl className="sheet now-proposal">
            <div>
              <dt>{m.spec_request()}</dt>
              <dd className="work-request">{spec.request}</dd>
            </div>
            {spec.criteria.length ? (
              <div>
                <dt>{m.spec_criteria()}</dt>
                <dd>
                  <ol className="spec-criteria">
                    {spec.criteria.map((criterion, n) => (
                      <li key={n}>{criterion}</li>
                    ))}
                  </ol>
                </dd>
              </div>
            ) : null}
          </dl>
        ) : (
          <div className="now-grid">
            <figure className="now-screen">
              {main && workId ? (
                <>
                  <a
                    className="now-shot"
                    href={`/v1/works/${workId}/captures/${encodeURIComponent(main.key)}`}
                    target="_blank"
                    rel="noreferrer"
                    title={m.work_capture_open()}
                  >
                    <img
                      src={`/v1/works/${workId}/captures/${encodeURIComponent(main.key)}`}
                      alt={m.work_capture_alt({ text: main.text })}
                    />
                  </a>
                  <figcaption>
                    <time dateTime={main.at}>{clock(main.at)}</time> {main.text}
                  </figcaption>
                </>
              ) : (
                <p className="now-empty">{live ? m.now_no_capture_live() : m.now_no_capture()}</p>
              )}
              {shots.length > 1 && workId ? (
                <ul className="now-thumbs" aria-label={m.now_captures()}>
                  {shots.slice(-5).map((shot) => (
                    <li key={shot.key}>
                      <button
                        type="button"
                        aria-pressed={shot.key === main?.key}
                        title={shot.text}
                        onClick={() => setShown(shot.key)}
                      >
                        <img
                          src={`/v1/works/${workId}/captures/${encodeURIComponent(shot.key)}`}
                          alt={m.work_capture_alt({ text: shot.text })}
                          loading="lazy"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </figure>
          </div>
        )}

        {spec.verdict ? <VerdictLine verdict={spec.verdict} /> : null}
        {problem ? (
          <p className="msg err" role="alert">
            {problem}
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
          {live || spec.gate === 'review' ? (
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
          <a className="btn ghost" href={`/projects/${slug}/specs/${spec.id}`}>
            {m.work_spec_link()}
          </a>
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
              <label htmlFor="now-change">{m.spec_change_label()}</label>
              <textarea
                id="now-change"
                className="in-ta"
                rows={2}
                maxLength={8000}
                value={change}
                onChange={(event) => setChange(event.target.value)}
              />
            </div>
            <div className="works-go">
              <span className="sp" />
              <button type="submit" className="btn" disabled={busy !== null || !change.trim()}>
                {m.spec_change()}
              </button>
            </div>
          </form>
        ) : null}
        {spec.lastWork ? (
          <div className="now-feed">
            <div className="now-feed-h">
              <h3>{m.work_feed()}</h3>
              {live ? (
                <span className="state">
                  <span className="live" aria-hidden="true" />
                  {m.work_live()}
                </span>
              ) : null}
            </div>
            {lines.length && workId ? (
              <ol className="work-feed" aria-live={live ? 'polite' : 'off'}>
                {lines.map((line) => (
                  <FeedLine key={line.key} line={line} workId={workId} ready={ready} />
                ))}
              </ol>
            ) : (
              <p className="st-note">{m.work_feed_empty()}</p>
            )}
            {workId ? (
              <a className="lnk" href={`/projects/${slug}/works/${workId}`}>
                {m.now_full_feed()}
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
