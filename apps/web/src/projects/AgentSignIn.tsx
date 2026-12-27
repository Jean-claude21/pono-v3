import { useEffect, useState, type FormEvent } from 'react';
import { BRANDS, Icon } from '@pono/design';
import type { SandboxAgent, SandboxAgentsResponse, SandboxSignInResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { zone } from '@/shell/zone.ts';

/** Codes the sign-in answers with, in the person's words: what happened, and what to do. */
const PROBLEM: Record<string, () => string> = {
  sign_in_code_invalid: m.signin_error_code,
  sign_in_refused: m.signin_error_refused,
  sign_in_expired: m.signin_error_expired,
  sign_in_failed: m.signin_error_failed,
  sign_out_failed: m.signin_error_out,
  agent_unavailable: m.signin_error_failed,
  sandbox_busy: m.sandbox_error_busy,
  sandbox_unconfigured: m.sandbox_error_unconfigured,
  environment_failed: m.sandbox_error_environment,
  host_failed: m.project_error_host_failed,
};
/** After these, the attempt is over: the person starts again from the button. */
const OVER = ['sign_in_refused', 'sign_in_expired'];

/** The agents the person signs in to for this project, each with its own card (spec 063). */
export function AgentSignIn({ slug, on }: Readonly<{ slug: string; on: boolean }>) {
  const [agents, setAgents] = useState<SandboxAgent[] | null>(null);
  useEffect(() => {
    if (!on) return;
    let left = false;
    void fetch(`/v1/projects/${slug}/sandbox/agents`)
      .then((r) => (r.ok ? (r.json() as Promise<SandboxAgentsResponse>) : { agents: [] }))
      .then((read) => !left && setAgents(read.agents))
      .catch(() => !left && setAgents([]));
    return () => {
      left = true;
    };
  }, [slug, on]);
  return (agents ?? []).map((agent) => (
    <SignInCard
      key={agent.agent}
      slug={slug}
      status={agent}
      onChange={(next) =>
        setAgents((all) => (all ?? []).map((a) => (a.agent === next.agent ? next : a)))
      }
    />
  ));
}

function SignInCard({
  slug,
  status,
  onChange,
}: Readonly<{ slug: string; status: SandboxAgent; onChange: (next: SandboxAgent) => void }>) {
  const brand = BRANDS[status.agent]!;
  const name = brand.name;
  const at = `/v1/projects/${slug}/sandbox/agents/${status.agent}`;
  const [url, setUrl] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<null | 'start' | 'code' | 'out'>(null);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const day = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeZone: zone() });
  const fieldId = `code-${status.agent}`;

  /** Sends one step; says the problem and gives `null` when it did not work. */
  async function step<T>(
    kind: 'start' | 'code' | 'out',
    method: 'POST' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<T | null> {
    setBusy(kind);
    setProblem(null);
    const response = await sendJson(method, `${at}${path}`, body).catch(() => null);
    const said = (await response?.json().catch(() => ({}))) as
      (T & { error?: { code?: string } }) | undefined;
    setBusy(null);
    if (response?.ok) return said ?? ({} as T);
    const problemCode = said?.error?.code ?? '';
    setProblem(response ? (PROBLEM[problemCode] ?? m.signin_error_failed)() : m.error_network());
    if (OVER.includes(problemCode)) {
      setUrl(null);
      setCode('');
    }
    return null;
  }

  async function start() {
    const answer = await step<SandboxSignInResponse>('start', 'POST', '/sign-in');
    if (answer) setUrl(answer.url);
  }
  async function finish(event: FormEvent) {
    event.preventDefault();
    const next = await step<SandboxAgent>('code', 'POST', '/code', { code });
    if (!next) return;
    setUrl(null);
    setCode('');
    onChange(next);
  }
  async function leave() {
    if (!confirming) return setConfirming(true);
    const done = await step<object>('out', 'DELETE', '');
    setConfirming(false);
    if (done) onChange({ ...status, signedInAt: null, endsAt: null });
  }

  return (
    <section className="box" aria-labelledby={`signin-${status.agent}`}>
      <header className="box-h">
        <span className="agent-logo" aria-hidden="true">
          <Icon name={brand.icon} />
        </span>
        <h2 id={`signin-${status.agent}`}>{name}</h2>
        <span className="sp" />
        <span className={status.signedInAt ? 'state ok' : 'state'}>
          <i aria-hidden="true" />
          {status.signedInAt ? m.signin_on() : m.signin_off()}
        </span>
      </header>
      <div className="box-b agent-b">
        <p className="msg">
          {status.signedInAt
            ? status.endsAt
              ? m.signin_until({ date: day.format(new Date(status.endsAt)) })
              : m.signin_on_note({ agent: name })
            : m.signin_note({ agent: name })}
        </p>
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{problem}</span>
          </p>
        ) : null}

        {url ? (
          <form className="agent-form" onSubmit={finish}>
            <ol className="agent-steps">
              <li>
                <span>{m.signin_step1({ agent: name })}</span>
                <a className="btn pri" href={url} target="_blank" rel="noreferrer">
                  {m.signin_open({ agent: name })}
                </a>
              </li>
              <li>
                <label htmlFor={fieldId}>{m.signin_step2({ agent: name })}</label>
                <input
                  id={fieldId}
                  className="in-t mono"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  required
                />
              </li>
            </ol>
            <div className="acts">
              <button
                type="submit"
                className="btn pri"
                disabled={busy !== null || code.trim() === ''}
              >
                {busy === 'code' ? m.signin_checking() : m.signin_finish()}
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => setUrl(null)}
                disabled={busy !== null}
              >
                {m.agents_cancel()}
              </button>
            </div>
          </form>
        ) : status.signedInAt ? (
          <div className="acts">
            <button
              type="button"
              className={confirming ? 'btn danger' : 'btn ghost'}
              onClick={leave}
              disabled={busy !== null}
            >
              {confirming ? m.agents_disconnect_confirm() : m.signin_out()}
            </button>
            {confirming ? (
              <button type="button" className="btn ghost" onClick={() => setConfirming(false)}>
                {m.agents_cancel()}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="acts">
            <button type="button" className="btn pri" onClick={start} disabled={busy !== null}>
              {busy === 'start' ? m.signin_starting() : m.signin_start({ agent: name })}
            </button>
          </div>
        )}
        {busy === 'start' ? <p className="st-note">{m.signin_starting_note()}</p> : null}
        <p className="st-note">{m.signin_safety({ agent: name })}</p>
      </div>
    </section>
  );
}
