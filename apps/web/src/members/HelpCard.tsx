import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import type { HelpResponse } from '@pono/contracts';
import { memberProblem } from '@/members/labels.ts';
import * as m from '@/paraglide/messages.js';
import { send } from '@/tools/useTools.ts';
import { dateTime } from '@/works/labels.ts';

const DAYS = { 1: m.help_day, 3: m.help_days_3, 7: m.help_days_7 } as const;
type Days = keyof typeof DAYS;
const LOOK: Record<HelpResponse['looks'][number]['what'], (at: { ref: string }) => string> = {
  project: () => m.help_look_project(),
  plan: () => m.help_look_plan(),
  spec: m.help_look_spec,
  works: () => m.help_look_works(),
  work: m.help_look_work,
  capture: () => m.help_look_capture(),
};

/** Let the people who run Pono read this project, for a while (spec 040). */
export function HelpCard({ slug }: Readonly<{ slug: string }>) {
  const base = `/v1/projects/${slug}/help`;
  const [read, setRead] = useState<HelpResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setRead((await response.json()) as HelpResponse);
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(method: 'POST' | 'DELETE', body?: unknown) {
    setBusy(true);
    const code = await send(method, base, body);
    setProblem(code);
    if (!code) setAsking(false);
    await load();
    setBusy(false);
  }

  const help = read?.help;
  return (
    <section className="box" id="help" aria-labelledby="help-h">
      <header className="box-h">
        <h2 id="help-h">{m.help_title()}</h2>
      </header>
      {!read ? (
        <p className="box-b st-note" role="status">
          {failed ? m.error_network() : m.people_loading()}
        </p>
      ) : (
        <>
          <div className="box-b stack">
            {help ? (
              <>
                <p className="msg">
                  {help.open
                    ? m.help_open_until({ date: dateTime(help.expiresAt) })
                    : m.help_closed()}
                </p>
                <Said by={m.help_you()} text={help.reason} />
                {help.answer ? (
                  <Said by={help.answeredBy ?? ''} text={help.answer} />
                ) : help.open ? (
                  <p className="st-note">{m.help_no_answer()}</p>
                ) : null}
              </>
            ) : (
              <p className="msg">{m.help_intro()}</p>
            )}
            {problem ? (
              <p className="err" role="alert">
                <Icon name="i-alert" />
                <span>{memberProblem(problem)}</span>
              </p>
            ) : null}
            {asking ? (
              <Ask busy={busy} onAsk={(body) => void act('POST', body)} onLeave={setAsking} />
            ) : (
              <div className="acts">
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => (help?.open ? void act('DELETE') : setAsking(true))}
                >
                  {help?.open ? m.help_close() : help ? m.help_again() : m.help_ask()}
                </button>
              </div>
            )}
          </div>
          {help ? (
            <div className="box-b stack">
              <h3 className="sub-h">{m.help_looks()}</h3>
              {read.looks.length ? (
                <ul className="help-l">
                  {read.looks.map((l, i) => (
                    <li key={i}>
                      <span>{LOOK[l.what]({ ref: l.ref ?? '' })}</span>
                      <small>
                        {l.by} · <time dateTime={l.at}>{dateTime(l.at)}</time>
                      </small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="st-note">{m.help_looks_none()}</p>
              )}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

/** What someone wrote, with who; as they typed it. */
export function Said({ by, text }: Readonly<{ by: string; text: string }>) {
  return (
    <div className="help-s">
      <b>{by}</b>
      <p>{text}</p>
    </div>
  );
}

function Ask({
  busy,
  onAsk,
  onLeave,
}: Readonly<{
  busy: boolean;
  onAsk: (body: { reason: string; days: Days }) => void;
  onLeave: (open: false) => void;
}>) {
  const [reason, setReason] = useState('');
  const [days, setDays] = useState<Days>(3);
  return (
    <form
      className="stack"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onAsk({ reason, days });
      }}
    >
      <div className="field">
        <label htmlFor="help-reason">{m.help_reason()}</label>
        <textarea
          id="help-reason"
          className="in-ta"
          rows={3}
          maxLength={2000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          autoFocus
          required
        />
      </div>
      <fieldset className="ppl-c help-d">
        <legend>{m.help_how_long()}</legend>
        {([1, 3, 7] as const).map((value) => (
          <label key={value}>
            <input
              type="radio"
              name="days"
              checked={days === value}
              onChange={() => setDays(value)}
            />
            <span>{DAYS[value]()}</span>
          </label>
        ))}
      </fieldset>
      <p className="st-note">{m.help_sees()}</p>
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy || reason.trim().length < 3}>
          {busy ? m.help_asking() : m.help_send()}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => onLeave(false)}>
          {m.agents_cancel()}
        </button>
      </div>
    </form>
  );
}
