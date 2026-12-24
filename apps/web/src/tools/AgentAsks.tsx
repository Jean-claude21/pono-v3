import { useEffect, useRef, useState } from 'react';
import { Icon } from '@pono/design';
import type { ProjectServersResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { problemText } from './labels.ts';
import { ServerLogo } from './ToolLogo.tsx';

type Ask = ProjectServersResponse['asks'][number];

const STATE: Record<Ask['state'], { label: () => string; tone: string }> = {
  waiting: { label: m.ask_waiting, tone: 'state wait' },
  running: { label: m.ask_running, tone: 'state wait' },
  done: { label: m.ask_done, tone: 'state ok' },
  failed: { label: m.ask_failed, tone: 'state bad' },
  unknown: { label: m.ask_unknown, tone: 'state bad' },
  refused: { label: m.ask_refused, tone: 'state' },
};

/** What the agent wants to do at a server: the exact values, and the person's word (spec 048). */
export function AgentAsks({
  slug,
  asks,
  onChanged,
}: Readonly<{ slug: string; asks: Ask[]; onChanged: () => Promise<void> }>) {
  const box = useRef<HTMLElement>(null);
  const there = asks.length > 0;
  useEffect(() => {
    if (there && window.location.hash === '#asks') box.current?.scrollIntoView();
  }, [there]);
  // One just answered stays in its place, with what came of it.
  const [answered, setAnswered] = useState<string[]>([]);
  if (!there) return null;
  const now = asks.filter((k) => k.state === 'waiting' || answered.includes(k.id));
  const past = asks.filter((k) => !now.includes(k));
  return (
    <section className="box" id="asks" ref={box} aria-labelledby="asks-h">
      <header className="box-h">
        <h2 id="asks-h">
          {asks.some((k) => k.state === 'waiting') ? m.asks_title() : m.asks_title_past()}
        </h2>
      </header>
      {now.length ? (
        <ul className="box-b otl">
          {now.map((ask) => (
            <AskLine
              key={ask.id}
              ask={ask}
              slug={slug}
              onAnswered={async () => {
                setAnswered((ids) => [...ids, ask.id]);
                await onChanged();
              }}
            />
          ))}
        </ul>
      ) : null}
      {past.length ? (
        <details className="sig-past">
          <summary>{m.asks_past({ count: String(past.length) })}</summary>
          <ul className="box-b otl">
            {past.map((ask) => (
              <AskLine key={ask.id} ask={ask} slug={slug} />
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

export function AskLine({
  ask,
  slug,
  onAnswered,
}: Readonly<{ ask: Ask; slug: string; onAnswered?: () => Promise<void> }>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const values = Object.entries(ask.arguments);

  async function answer(yes: boolean) {
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/projects/${slug}/asks/${ask.id}`, { yes }).catch(
      () => null,
    );
    const said = (await response?.json().catch(() => null)) as {
      error?: { code?: string };
    } | null;
    if (!response?.ok) setProblem(said?.error?.code ?? 'failed');
    await onAnswered?.();
    setBusy(false);
  }

  return (
    <li className="otl-r">
      <ServerLogo name={ask.server} />
      <span className="otl-t">
        <b>{m.ask_at({ gesture: ask.gesture, server: ask.server })}</b>
        {ask.reason ? <small>{ask.reason}</small> : null}
      </span>
      <span className={STATE[ask.state].tone}>
        <i aria-hidden="true" />
        {STATE[ask.state].label()}
      </span>
      <div className="otl-m" aria-live="polite">
        {values.length ? (
          <dl className="ask-v">
            {values.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{typeof value === 'string' ? value : JSON.stringify(value, null, 1)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="st-note">{m.ask_no_value()}</p>
        )}
        {ask.state === 'unknown' ? <p className="otl-w">{m.ask_unknown_note()}</p> : null}
        {ask.answer ? (
          <div className="skf">
            <details>
              <summary>
                <b>{m.ask_answer({ server: ask.server })}</b>
              </summary>
              <pre>{ask.answer}</pre>
            </details>
          </div>
        ) : null}
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{problemText(problem)}</span>
          </p>
        ) : null}
        {ask.state === 'waiting' ? (
          <div className="acts">
            <button
              type="button"
              className="btn pri"
              disabled={busy}
              onClick={() => void answer(true)}
            >
              {busy ? m.ask_running() : m.ask_yes()}
            </button>
            <button
              type="button"
              className="btn ghost"
              disabled={busy}
              onClick={() => void answer(false)}
            >
              {m.ask_no()}
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}
