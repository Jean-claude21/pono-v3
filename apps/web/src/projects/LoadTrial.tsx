import { useEffect, useState } from 'react';
import { Icon } from '@pono/design';
import { LOAD_VISITORS, type LoadResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import { moment } from '@/board/labels.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

type Run = LoadResponse['runs'][number];

const PROBLEM: Record<string, () => string> = {
  load_no_answer: m.load_problem_no_answer,
  load_interrupted: m.load_problem_interrupted,
  load_busy: m.load_problem_busy,
  load_no_release: m.load_no_release,
};
const problemOf = (code: string | null | undefined) => (PROBLEM[code ?? ''] ?? m.autonomy_error)();
const read = (path: string) =>
  fetch(path, { credentials: 'same-origin' })
    .then((r) => (r.ok ? (r.json() as Promise<LoadResponse>) : null))
    .catch(() => null);

/**
 * How many visitors at once the test release holds (spec 051): the number wanted, a trial on
 * demand, and the last result. The end of a trial comes by itself, the server holds the answer.
 */
export function LoadTrial({ slug }: Readonly<{ slug: string }>) {
  const path = `/v1/projects/${slug}/load`;
  const [load, setLoad] = useState<LoadResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const last = load?.runs[0];
  const going = last?.state === 'running' ? last.id : null;

  useEffect(() => {
    let alive = true;
    void read(path).then((next) => alive && next && setLoad(next));
    return () => {
      alive = false;
    };
  }, [path]);
  useEffect(() => {
    if (!going) return;
    let alive = true;
    void (async () => {
      // A trial lasts under a minute, an answer is held for 25 seconds: a few are always enough.
      for (let i = 0; alive && i < 6; i += 1) {
        const next = await read(`${path}?wait=1`);
        if (!alive || !next) return;
        if (next.runs[0]?.state !== 'running') return setLoad(next);
      }
    })();
    return () => {
      alive = false;
    };
  }, [going, path]);

  async function send(method: 'PUT' | 'POST', body: unknown) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const response = await sendJson(method, path, body).catch(() => null);
    const said = (await response?.json().catch(() => null)) as
      (LoadResponse & { error?: { code?: string } }) | null;
    setBusy(false);
    if (response?.ok && said) return setLoad(said);
    // Started elsewhere meanwhile: the page shows that one.
    if (said?.error?.code === 'load_running') {
      const next = await read(path);
      return next ? setLoad(next) : undefined;
    }
    setProblem(problemOf(said?.error?.code));
  }

  if (!load) return null;
  return (
    <div className="auto-f ld" aria-busy={busy}>
      <label className="auto-h" htmlFor="load-wanted">
        {m.load_wanted()}
      </label>
      <select
        id="load-wanted"
        className="in-t ld-n"
        value={load.visitors}
        onChange={(event) => void send('PUT', { visitors: Number(event.target.value) })}
      >
        {LOAD_VISITORS.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
      {load.ready ? (
        <button
          type="button"
          className="btn auto-add"
          aria-disabled={going ? true : undefined}
          onClick={() => (going ? undefined : void send('POST', {}))}
        >
          {m.load_try()}
        </button>
      ) : (
        <p className="st-note">
          {m.load_no_release()}{' '}
          <a className="lnk" href={`/projects/${slug}?tab=publish`}>
            {m.load_open_publish()}
          </a>
        </p>
      )}
      <div role="status">{going ? <p className="st-note">{m.load_going()}</p> : null}</div>
      {last && !going ? <Result slug={slug} run={last} wanted={load.visitors} /> : null}
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{problem}</span>
        </p>
      ) : null}
    </div>
  );
}

function Result({ slug, run, wanted }: Readonly<{ slug: string; run: Run; wanted: number }>) {
  if (run.state === 'failed')
    return (
      <p className="err">
        <Icon name="i-alert" />
        <span>{problemOf(run.failure)}</span>
      </p>
    );
  const held = run.held ?? 0;
  const limited = run.rungs.some((r) => !r.held && r.limited * 2 > r.failed);
  const number = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 });
  return (
    <div className="ld-r">
      <p className={held >= wanted ? 'state ok' : 'state'}>
        <i aria-hidden="true" />
        {held >= 100
          ? m.load_holds_all()
          : held
            ? m.load_holds({ count: String(held) })
            : m.load_holds_none()}
      </p>
      <p className="st-note">
        {(held >= wanted ? m.load_enough : m.load_low)({ count: String(wanted) })}{' '}
        {limited ? m.load_limited() : null}
      </p>
      {run.spec ? (
        <a className="lnk" href={`/projects/${slug}/specs/${run.spec}`}>
          {m.load_repair()}
        </a>
      ) : null}
      <ul className="ld-l">
        {run.rungs.map((r) => (
          <li key={r.visitors}>
            <span>{m.load_rung({ count: String(r.visitors) })}</span>
            <span>{m.load_rung_time({ seconds: number.format(Math.max(r.p95, 100) / 1000) })}</span>
            <span>
              {m.load_rung_errors({
                percent: number.format(r.opened ? (100 * r.failed) / r.opened : 0),
              })}
            </span>
            <span>{r.held ? m.load_held() : m.load_not_held()}</span>
          </li>
        ))}
      </ul>
      <p className="st-note">{m.load_when({ at: moment(run.at), pages: run.pages.join(', ') })}</p>
    </div>
  );
}
