import { zone } from '@/shell/zone.ts';
import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import type { AdminBenchResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

type Entry = AdminBenchResponse['runs'][number]['entries'][number];

const STATE = {
  building: m.admin_bench_state_building,
  judging: m.admin_bench_state_judging,
  judged: m.admin_bench_state_judged,
  unreadable: m.admin_bench_state_unreadable,
  failed: m.admin_bench_state_failed,
} as const;
const WHY: Record<string, () => string> = {
  no_captures: m.admin_bench_why_no_captures,
  judge_unavailable: m.admin_bench_why_judge_unavailable,
  judge_failed: m.admin_bench_why_judge_failed,
  expired: m.admin_bench_why_expired,
};
const BETTER = {
  new: m.admin_bench_better_new,
  previous: m.admin_bench_better_previous,
  same: m.admin_bench_better_same,
} as const;

/** The quality bench in the Administration (spec 024): the last pass, one line per reference. */
export function BenchCard({ bench }: { bench: AdminBenchResponse }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const locale = getLocale();
  const moment = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone(),
  });
  const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const signed = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  });
  const run = bench.runs[0];
  const running = run?.state === 'running';

  async function launch() {
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', '/v1/admin/bench').catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      const code = response
        ? ((await response.json().catch(() => null)) as { error?: { code?: string } } | null)?.error
            ?.code
        : undefined;
      return setProblem(code === 'bench_running' ? m.admin_bench_busy() : m.admin_bench_error());
    }
    await router.invalidate();
  }

  const status = (entry: Entry) => {
    if (entry.state === 'judged' && entry.goingDown) return 'is-failure';
    if (entry.state === 'judged') return 'is-success';
    if (entry.state === 'failed' || entry.state === 'unreadable') return 'is-failure';
    return 'is-pending';
  };

  return (
    <section aria-labelledby="admin-bench" className="bench">
      <p className="msg" id="admin-bench">
        <b>{m.admin_bench()}</b> · <span className="muted">{m.admin_bench_note()}</span>
      </p>
      {run ? (
        <p className="bench-run">
          <span className="bench-fig">
            {m.admin_bench_run({ date: moment.format(new Date(run.createdAt)) })}
          </span>
          {' · '}
          <span className="bench-fig">
            {m.admin_bench_skills({ short: run.fingerprint.slice(0, 7) })}
          </span>
          {' · '}
          <span>{running ? m.admin_bench_running() : m.admin_bench_done()}</span>
          {run.fingerprint !== bench.fingerprint ? (
            <>
              {' · '}
              <b className="bench-changed">{m.admin_bench_changed()}</b>
            </>
          ) : null}
        </p>
      ) : (
        <p className="done">{m.admin_bench_none()}</p>
      )}
      {run ? (
        <ul className="bench-list">
          {run.entries.map((entry) => (
            <li key={entry.id} className="bench-row">
              <span className={`ci ${status(entry)}`}>
                <i aria-hidden="true" />
                <b>{entry.name}</b>
              </span>
              <span className="bench-state">
                {entry.state === 'judged' && entry.goingDown ? (
                  <b className="bench-down">{m.admin_bench_down()}</b>
                ) : (
                  STATE[entry.state]()
                )}
                {entry.state === 'failed' && entry.failure
                  ? ` · ${(WHY[entry.failure] ?? (() => m.admin_bench_why_other({ code: entry.failure! })))()}`
                  : null}
              </span>
              {entry.scores ? (
                <span className="bench-score bench-fig">
                  <b>{m.admin_bench_score({ total: one.format(entry.scores.total) })}</b>
                  {' · '}
                  {entry.previous
                    ? m.admin_bench_gap({
                        gap: signed.format(entry.scores.total - entry.previous.total),
                      })
                    : m.admin_bench_first()}
                  {entry.better ? ` · ${BETTER[entry.better]()}` : null}
                </span>
              ) : null}
              {entry.scores ? (
                <span className="bench-axes bench-fig muted">
                  {m.admin_bench_axes({
                    design: one.format(entry.scores.design),
                    clarity: one.format(entry.scores.clarity),
                    fidelity: one.format(entry.scores.fidelity),
                    phone: one.format(entry.scores.phone),
                  })}
                </span>
              ) : null}
              {entry.scores?.why ? <span className="bench-why">{entry.scores.why}</span> : null}
              {entry.captures.length ? (
                <span className="bench-shots" aria-label={m.admin_bench_captures()}>
                  {entry.captures.map((shot) => (
                    <a
                      key={shot.position}
                      href={`/v1/admin/bench/captures/${entry.id}/${shot.position}`}
                      target="_blank"
                      rel="noreferrer"
                      title={shot.label}
                    >
                      <img
                        src={`/v1/admin/bench/captures/${entry.id}/${shot.position}`}
                        alt={shot.label}
                      />
                    </a>
                  ))}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="acts">
        <button
          type="button"
          className="btn pri"
          disabled={busy || running}
          onClick={() => void launch()}
        >
          {m.admin_bench_launch()}
        </button>
        <span className="bench-cost muted">
          {running
            ? m.admin_bench_busy()
            : m.admin_bench_launch_note({ count: String(bench.references.length) })}
        </span>
      </div>
      {problem ? (
        <p className="bench-problem" role="alert">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
