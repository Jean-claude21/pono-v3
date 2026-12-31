import { useState } from 'react';
import { Icon } from '@pono/design';
import type { PreviewResponse, SandboxResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';

type State = SandboxResponse['state'];

const STATE_LABEL: Record<State, () => string> = {
  none: m.sandbox_state_none,
  preparing: m.sandbox_state_preparing,
  running: m.sandbox_state_running,
  paused: m.sandbox_state_paused,
  stopped: m.sandbox_state_stopped,
  failed: m.sandbox_state_failed,
};

/** Error codes the sandbox routes answer with, in the person's words. */
const PROBLEM: Record<string, () => string> = {
  preview_unavailable: m.sandbox_error_preview,
  sandbox_not_running: m.sandbox_error_not_running,
  sandbox_busy: m.sandbox_error_busy,
  sandbox_unconfigured: m.sandbox_error_unconfigured,
  environment_failed: m.sandbox_error_environment,
  sandbox_gone: m.sandbox_error_gone,
  host_failed: m.project_error_host_failed,
};

const problemOf = (code: string | null | undefined) =>
  (PROBLEM[code ?? ''] ?? PROBLEM.host_failed!)();

function stateClass(state: State): string {
  if (state === 'running') return 'state ok';
  if (state === 'failed') return 'state bad';
  return 'state';
}

/** The project's sandbox: state, actions, what the agent can reach, and the preview. */
export function SandboxCard({
  slug,
  initial,
}: {
  slug: string;
  /** `null` when the server cannot open sandboxes. */
  initial: SandboxResponse | null;
}) {
  const [sandbox, setSandbox] = useState(initial);
  const [busy, setBusy] = useState<null | 'open' | 'pause' | 'stop' | 'preview'>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function act(action: 'open' | 'pause' | 'stop' | 'preview') {
    setBusy(action);
    setProblem(null);
    // Opened before the request, so the browser lets the preview tab through.
    const tab = action === 'preview' ? window.open('', '_blank') : null;
    const response = await sendJson('POST', `/v1/projects/${slug}/sandbox/${action}`).catch(
      () => null,
    );
    setBusy(null);
    setConfirmStop(false);
    if (!response) {
      tab?.close();
      return setProblem(m.error_network());
    }
    const body = (await response.json().catch(() => null)) as
      (SandboxResponse & PreviewResponse & { error?: { code?: string } }) | null;
    if (!response.ok) {
      tab?.close();
      return setProblem(problemOf(body?.error?.code));
    }
    if (action === 'preview' && body?.url) {
      if (tab) tab.location.href = body.url;
      else window.location.href = body.url;
      return;
    }
    if (body) setSandbox(body);
  }

  if (!sandbox) {
    return (
      <section className="box" aria-labelledby="sandbox">
        <header className="box-h">
          <h2 id="sandbox">{m.sandbox_title()}</h2>
        </header>
        <div className="box-b">
          <p className="st-note">{m.sandbox_error_unconfigured()}</p>
        </div>
      </section>
    );
  }

  const state: State = busy === 'open' ? 'preparing' : sandbox.state;
  // The person can sign in here: the agent then reaches its provider without Pono's relay.
  const own = Object.values(sandbox.roles).includes('agent');
  const canOpen =
    state === 'none' || state === 'stopped' || state === 'failed' || state === 'paused';

  return (
    <section className="box" aria-labelledby="sandbox">
      <header className="box-h">
        <h2 id="sandbox">{m.sandbox_title()}</h2>
        <span className="sp" />
        <span className={stateClass(state)}>
          <i aria-hidden="true" />
          {STATE_LABEL[state]()}
        </span>
      </header>
      <div className="box-b sandbox-b">
        {state === 'none' ? <p className="msg">{m.sandbox_none_note()}</p> : null}
        {state === 'stopped' ? <p className="msg">{m.sandbox_stopped_note()}</p> : null}
        {state === 'failed' && !problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{problemOf(sandbox.failure)}</span>
          </p>
        ) : null}
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{problem}</span>
          </p>
        ) : null}

        <div className="acts">
          {canOpen ? (
            <button
              type="button"
              className="btn pri"
              onClick={() => act('open')}
              disabled={busy !== null}
            >
              {state === 'paused' ? m.sandbox_resume() : m.sandbox_open()}
            </button>
          ) : null}
          {state === 'preparing' ? (
            <button type="button" className="btn pri" disabled>
              {m.sandbox_opening()}
            </button>
          ) : null}
          {state === 'running' ? (
            <>
              <button
                type="button"
                className="btn pri"
                onClick={() => act('preview')}
                disabled={busy !== null}
              >
                <Icon name="i-eye" />
                {m.sandbox_preview()}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => act('pause')}
                disabled={busy !== null}
              >
                {m.sandbox_pause()}
              </button>
            </>
          ) : null}
          {(state === 'running' || state === 'paused' || state === 'failed') && !confirmStop ? (
            <button
              type="button"
              className="btn ghost"
              onClick={() => setConfirmStop(true)}
              disabled={busy !== null}
            >
              {m.sandbox_stop()}
            </button>
          ) : null}
          {confirmStop ? (
            <button
              type="button"
              className="btn danger"
              onClick={() => act('stop')}
              disabled={busy !== null}
            >
              {m.sandbox_stop_confirm()}
            </button>
          ) : null}
        </div>
        {state === 'preparing' ? <p className="st-note">{m.sandbox_opening_note()}</p> : null}
        {confirmStop ? <p className="st-note">{m.sandbox_stop_note()}</p> : null}
        {state === 'running' || state === 'paused' ? (
          <p className="st-note">{m.sandbox_idle({ minutes: String(sandbox.idleMinutes) })}</p>
        ) : null}

        <dl className="sheet">
          <div>
            <dt>{m.sandbox_network()}</dt>
            <dd>
              <ul className="net-list">
                {sandbox.network.map((host) => (
                  <li key={host}>
                    {sandbox.roles[host] === 'included' ? (
                      <span>{m.sandbox_host_included()}</span>
                    ) : (
                      <span className="mono">{host}</span>
                    )}
                    <span>
                      {sandbox.roles[host] === 'registry'
                        ? m.sandbox_host_registry()
                        : sandbox.roles[host] === 'database'
                          ? m.sandbox_host_database()
                          : sandbox.roles[host] === 'agent'
                            ? m.sandbox_host_agent()
                            : sandbox.roles[host] === 'included'
                              ? m.sandbox_host_included_role()
                              : m.sandbox_host_relay()}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="st-note">
                {own ? m.sandbox_network_note_own() : m.sandbox_network_note()}
              </p>
            </dd>
          </div>
          <div>
            <dt>{m.sandbox_token()}</dt>
            <dd>{own ? m.sandbox_token_own() : m.sandbox_token_value()}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
