import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import type { HandoverResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { problemText } from '@/tools/labels.ts';
import { send } from '@/tools/useTools.ts';

type Stage = HandoverResponse['databases'][number]['stage'];
type Mode = 'rest' | 'take' | 'leave';

const DATABASE: Record<Stage, () => string> = {
  production: m.project_database_production,
  staging: m.project_database_staging,
};
const SITE: Record<Stage, () => string> = {
  production: m.handover_site_production,
  staging: m.handover_site_staging,
};

/** What this screen says differently from the tools' own words. */
const PROBLEM: Record<string, () => string> = {
  work_running: m.handover_error_work,
  release_busy: m.handover_error_release,
  database_not_allowed: m.handover_error_plan,
  tool_unreachable: m.handover_error_unreachable,
  databases_at_pono: m.handover_error_at_pono,
  databases_moving: m.handover_error_moving,
  copy_unreachable: m.handover_error_copy,
  confirmation_mismatch: m.project_error_confirmation_mismatch,
};
const said = (code: string) => (PROBLEM[code] ?? (() => problemText(code)))();

const Problem = ({ code }: Readonly<{ code: string | null }>) =>
  code ? (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      <span>{said(code)}</span>
    </p>
  ) : null;

/** Whose each thing is, taking the databases, copying them, and leaving (spec 030). */
export function HandoverCard({
  slug,
  name,
  onTaken,
}: Readonly<{ slug: string; name: string; onTaken: () => void }>) {
  const base = `/v1/projects/${slug}/handover`;
  const [read, setRead] = useState<HandoverResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>('rest');
  const box = useRef<HTMLElement>(null);
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setRead((await response.json()) as HandoverResponse);
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);
  const there = read !== null;
  useEffect(() => {
    // The address the chat gives: this card, once it is drawn.
    if (there && window.location.hash === '#handover') box.current?.scrollIntoView();
  }, [there]);

  const atPono = read?.databases.some((d) => d.owner === 'pono') ?? false;
  return (
    <section className="box" id="handover" ref={box} aria-labelledby="handover-h">
      <header className="box-h">
        <h2 id="handover-h">{m.handover_title()}</h2>
        <span className="sp" />
        {read ? (
          <a className="btn ghost" href={`${base}/sheet?language=${getLocale()}`} download>
            {m.handover_sheet()}
          </a>
        ) : null}
      </header>
      {!read ? (
        <p className="box-b st-note" role="status">
          {failed ? m.error_network() : m.handover_loading()}
        </p>
      ) : (
        <>
          <div className="box-b">
            <p className="msg">{introOf(read)}</p>
          </div>
          <Things read={read} base={base} />
          <div className="box-b stack">
            {atPono && mode === 'rest' ? (
              <TakeIntro read={read} onTake={() => setMode('take')} />
            ) : null}
            {mode === 'take' ? (
              <Take
                read={read}
                base={base}
                onClose={() => setMode('rest')}
                onLoad={load}
                onDone={async () => {
                  await load();
                  setMode('rest');
                  onTaken();
                }}
              />
            ) : null}
            {!atPono && mode === 'rest' ? (
              <div className="del-intro">
                <p className="st-note">{m.handover_leave_intro()}</p>
                <button type="button" className="btn" onClick={() => setMode('leave')}>
                  {m.handover_leave_open()}
                </button>
              </div>
            ) : null}
            {mode === 'leave' ? (
              <Leave
                read={read}
                base={base}
                name={name}
                slug={slug}
                onClose={() => setMode('rest')}
              />
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}

function introOf(read: HandoverResponse): string {
  if (read.moving) return m.handover_half({ account: read.moving.account });
  if (read.databases.every((d) => d.owner === 'person')) return m.handover_intro_yours();
  return read.sites.length ? m.handover_intro_pono() : m.handover_intro_code();
}

const Whose = ({ pono }: Readonly<{ pono?: boolean }>) => (
  <span className={pono ? 'state' : 'state ok'}>
    <i aria-hidden="true" />
    {pono ? m.handover_at_pono() : m.handover_yours()}
  </span>
);

const host = (address: string) => (URL.canParse(address) ? new URL(address).host : address);

function Things({ read, base }: Readonly<{ read: HandoverResponse; base: string }>) {
  const [copying, setCopying] = useState<Stage | null>(null);
  const [copied, setCopied] = useState<Stage | null>(null);
  const [problem, setProblem] = useState<{ stage: Stage; code: string } | null>(null);

  async function copy(stage: Stage) {
    setCopying(stage);
    setCopied(null);
    setProblem(null);
    const response = await sendJson('POST', `${base}/copy`, { stage }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as {
      url?: string;
      error?: { code?: string };
    } | null;
    setCopying(null);
    if (!response?.ok || !body?.url)
      return setProblem({ stage, code: body?.error?.code ?? 'failed' });
    setCopied(stage);
    // The browser saves the file and keeps the page.
    window.location.assign(body.url);
  }

  const names = [...new Set(read.keys.map((k) => k.name))];
  return (
    <ul className="box-b otl">
      {read.repository ? (
        <li className="otl-r is-plain">
          <span className="otl-t">
            <b>{m.handover_code()}</b>
            <small>
              <a className="lnk" href={read.repository.url} target="_blank" rel="noreferrer">
                {read.repository.name}
              </a>
            </small>
          </span>
          <Whose />
        </li>
      ) : null}
      {read.databases.map((d) => (
        <li key={d.stage} className="otl-r is-plain">
          <span className="otl-t">
            <b>{DATABASE[d.stage]()}</b>
            <small>
              {d.page ? (
                <a className="lnk" href={d.page} target="_blank" rel="noreferrer">
                  {d.account}
                </a>
              ) : (
                m.handover_on_pono()
              )}
            </small>
          </span>
          <Whose pono={d.owner === 'pono'} />
          {read.copies ? (
            <div className="otl-m">
              <Problem code={problem?.stage === d.stage ? problem.code : null} />
              {copied === d.stage ? (
                <p className="st-note" role="status">
                  {m.handover_copy_started()}
                </p>
              ) : null}
              <div className="acts">
                <button
                  type="button"
                  className="btn ghost"
                  aria-label={`${m.handover_copy()} (${DATABASE[d.stage]()})`}
                  disabled={copying !== null}
                  onClick={() => void copy(d.stage)}
                >
                  {copying === d.stage ? m.handover_copy_opening() : m.handover_copy()}
                </button>
              </div>
            </div>
          ) : null}
        </li>
      ))}
      {read.sites.map((s) => (
        <li key={s.stage} className="otl-r is-plain">
          <span className="otl-t">
            <b>{SITE[s.stage]()}</b>
            <small>
              <a className="lnk" href={s.address} target="_blank" rel="noreferrer">
                {host(s.address)}
              </a>{' '}
              · {s.account}
            </small>
          </span>
          <Whose />
        </li>
      ))}
      {read.domain ? (
        <li className="otl-r is-plain">
          <span className="otl-t">
            <b>{m.handover_domain()}</b>
            <small>{read.domain.name}</small>
          </span>
          <Whose />
        </li>
      ) : null}
      {names.length ? (
        <li className="otl-r is-plain">
          <span className="otl-t">
            <b>{m.tools_keys()}</b>
            <small>{names.join(', ')}</small>
          </span>
          <a className="lnk" href="?tab=tools&view=secrets">
            {m.handover_keys_see()}
          </a>
        </li>
      ) : null}
    </ul>
  );
}

function TakeIntro({ read, onTake }: Readonly<{ read: HandoverResponse; onTake: () => void }>) {
  return (
    <div className="del-intro">
      <p className="st-note">
        {read.moving
          ? m.handover_plan_site()
          : read.accounts.length
            ? m.handover_take_intro()
            : m.handover_take_no_account()}
      </p>
      {read.accounts.length ? (
        <button type="button" className="btn pri" onClick={onTake}>
          {read.moving ? m.handover_finish() : m.handover_take()}
        </button>
      ) : (
        <a className="btn" href="/connections?tab=tools">
          {m.tool_link_account()}
        </a>
      )}
    </div>
  );
}

function Take({
  read,
  base,
  onClose,
  onLoad,
  onDone,
}: Readonly<{
  read: HandoverResponse;
  base: string;
  onClose: () => void;
  onLoad: () => Promise<void>;
  onDone: () => Promise<void>;
}>) {
  const id = useId();
  const choices = read.accounts.flatMap((a) =>
    a.places.map((p) => ({ tool: a.tool, place: p.id, label: `${a.label} · ${p.name}` })),
  );
  const settled = read.moving
    ? choices.findIndex((c) => c.tool === read.moving!.tool && c.place === read.moving!.place)
    : -1;
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const choice = choices[settled < 0 ? index : settled] ?? choices[0]!;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const code = await send('POST', `${base}/databases`, {
      tool: choice.tool,
      place: choice.place,
    });
    if (!code) return onDone();
    // One may have passed: what the list says must be true again.
    await onLoad();
    setBusy(false);
    setProblem(code);
  }

  return (
    <form className="agent-form" onSubmit={(e) => void submit(e)}>
      {read.moving ? null : (
        <div className="field">
          <label htmlFor={`${id}-to`}>{m.handover_to()}</label>
          <select
            id={`${id}-to`}
            className="in-t"
            autoFocus
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {choices.map((c, i) => (
              <option key={`${c.tool}:${c.place}`} value={i}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="project-plan">
        <ul>
          <li>{m.handover_plan_site()}</li>
          <li>{m.handover_plan_after()}</li>
          <li>{m.handover_plan_cost()}</li>
        </ul>
      </div>
      <Problem code={problem} />
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy}>
          {busy ? m.handover_taking() : read.moving ? m.handover_finish() : m.handover_take()}
        </button>
        {busy ? null : (
          <button type="button" className="btn ghost" onClick={onClose}>
            {m.agents_cancel()}
          </button>
        )}
      </div>
    </form>
  );
}

function Leave({
  read,
  base,
  name,
  slug,
  onClose,
}: Readonly<{
  read: HandoverResponse;
  base: string;
  name: string;
  slug: string;
  onClose: () => void;
}>) {
  const id = useId();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const written = typed.trim().toLowerCase();
  const matches = written === slug || written === name.trim().toLowerCase();

  async function leave(event: FormEvent) {
    event.preventDefault();
    if (!matches) return;
    setBusy(true);
    setProblem(null);
    const code = await send('POST', `${base}/leave`, { confirm: typed });
    if (!code) {
      window.location.href = '/projects';
      return;
    }
    setBusy(false);
    setProblem(code);
  }

  return (
    <form className="agent-form del-f" onSubmit={(e) => void leave(e)}>
      <div className="project-plan">
        <p>{m.handover_stays()}</p>
        <ul>
          <li>{m.handover_stays_code()}</li>
          <li>{m.handover_stays_databases()}</li>
          {read.sites.length ? <li>{m.handover_stays_site()}</li> : null}
        </ul>
        <p>{m.handover_goes()}</p>
        <ul>
          <li>{m.handover_goes_rows()}</li>
          {read.keys.length ? <li>{m.handover_goes_keys()}</li> : null}
          <li>{m.handover_goes_watch()}</li>
        </ul>
        <p>{m.handover_password()}</p>
      </div>
      <div className="field">
        <label htmlFor={`${id}-name`}>{m.delete_confirm_label({ name })}</label>
        <input
          id={`${id}-name`}
          autoFocus
          className="in-t"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <Problem code={problem} />
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy || !matches}>
          {busy ? m.handover_leaving() : m.handover_leave()}
        </button>
        {busy ? null : (
          <button type="button" className="btn ghost" onClick={onClose}>
            {m.agents_cancel()}
          </button>
        )}
      </div>
    </form>
  );
}
