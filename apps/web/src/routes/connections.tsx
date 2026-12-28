import { zone } from '@/shell/zone.ts';
import { useState, type FormEvent } from 'react';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { BRANDS, Icon } from '@pono/design';
import type { AgentsResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import { IncludedCard } from '@/included/IncludedAgent.tsx';
import * as m from '@/paraglide/messages.js';
import { CopyLine } from '@/shell/CopyLine.tsx';
import { getLocale } from '@/paraglide/runtime.js';
import { Shell } from '@/shell/Shell.tsx';
import { Pane, pageSearch, tabOf, type PageTab } from '@/shell/Tabs.tsx';
import { usePageSearch } from '@/shell/usePageSearch.ts';
import { StackPane } from '@/tools/StackPane.tsx';
import { ToolsPane } from '@/tools/ToolsPane.tsx';
import { useStack } from '@/tools/useStack.ts';
import { useTools } from '@/tools/useTools.ts';
import { AssistantsCard, type AssistantsList } from '@/account/AssistantsCard.tsx';

/** The connector's address and the assistants connected (spec 011); `null` when unavailable. */
const listAssistants = createServerFn({ method: 'GET' }).handler(async () => {
  const response = await fetch(
    `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/assistants`,
    { headers: { cookie: getRequestHeader('cookie') ?? '' } },
  );
  if (!response.ok) return null;
  return (await response.json()) as AssistantsList;
});

const listAgents = createServerFn({ method: 'GET' }).handler(async () => {
  const response = await fetch(`${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/agents`, {
    headers: { cookie: getRequestHeader('cookie') ?? '' },
  });
  if (!response.ok) throw new Error(`agents: ${response.status}`);
  return ((await response.json()) as AgentsResponse).agents;
});

export const Route = createFileRoute('/connections')({
  validateSearch: pageSearch,
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async () => {
    const [agents, assistants] = await Promise.all([listAgents(), listAssistants()]);
    return { agents, assistants };
  },
  head: () => ({ meta: [{ title: `${m.nav_connections()} · ${m.meta_title()}` }] }),
  component: Connections,
});

type AgentStatus = AgentsResponse['agents'][number];
type AgentId = AgentStatus['agent'];

/** What each agent needs from the person: the command that produces the value, and the field. */
const AGENT: Record<
  AgentId,
  {
    command: string;
    step1: () => string;
    step2: () => string;
    /** When the command is not found: install the agent first (official guide). */
    missing: () => string;
    installUrl: () => string;
    multiline: boolean;
  }
> = {
  claude: {
    command: 'claude setup-token',
    step1: m.agents_claude_step1,
    step2: m.agents_claude_step2,
    missing: m.agents_claude_missing,
    installUrl: m.agents_claude_install_url,
    multiline: false,
  },
  codex: {
    command: 'codex login',
    step1: m.agents_codex_step1,
    step2: m.agents_codex_step2,
    missing: m.agents_codex_missing,
    installUrl: m.agents_codex_install_url,
    multiline: true,
  },
};

/** Problem codes the API answers with, in the person's words. */
const PROBLEM: Record<string, () => string> = {
  not_a_subscription_token: m.agents_error_not_token,
  api_key_refused: m.agents_error_api_key,
  not_a_codex_file: m.agents_error_not_codex,
  vault_unconfigured: m.agents_error_vault,
};

const WINDOW: Record<string, () => string> = {
  five_hour: m.agents_window_five_hour,
  seven_day: m.agents_window_seven_day,
};

/** What the person links: the assistants they talk to, the agents that build, their tools. */
function Connections() {
  const { viewer } = Route.useRouteContext();
  const { agents, assistants } = Route.useLoaderData();
  const at = usePageSearch(Route.useSearch());
  const read = useTools();
  const stack = useStack();
  const [wanted, setWanted] = useState<{ kind: string } | null>(null);
  const items: PageTab[] = [
    ...(assistants
      ? [
          {
            key: 'assistants',
            label: m.connections_assistants(),
            count: assistants.assistants.length,
          },
        ]
      : []),
    {
      key: 'agents',
      label: m.nav_agents(),
      count: agents.filter((a) => a.connectedAt).length,
    },
    { key: 'stack', label: m.connections_stack(), count: stack.stack?.length ?? 0 },
    { key: 'tools', label: m.connections_tools(), count: read.tools?.accounts.length ?? 0 },
  ];
  const tab = tabOf(at.tab, items);
  return (
    <Shell
      title={m.nav_connections()}
      current="/connections"
      viewer={viewer}
      tabs={{ items, current: tab, onSelect: (key) => at.go({ tab: key }) }}
    >
      {assistants ? (
        <Pane on={tab === 'assistants'}>
          <AssistantsCard list={assistants} />
          <p className="st-note">{m.agents_routine()}</p>
        </Pane>
      ) : null}
      <Pane on={tab === 'agents'}>
        <p className="msg">{m.agents_intro()}</p>
        <div className="agents g-2">
          {agents.map((status) => (
            <AgentCard key={status.agent} status={status} />
          ))}
          <IncludedCard on={tab === 'agents'} />
        </div>
        <p className="st-note">{m.agents_safety()}</p>
        {agents.some((a) => a.connectedAt) ? <p className="st-note">{m.agents_limit()}</p> : null}
      </Pane>
      <Pane on={tab === 'stack'}>
        <StackPane
          read={read}
          own={stack}
          shown={tab === 'stack'}
          onLink={(kind) => {
            setWanted({ kind });
            at.go({ tab: 'tools' });
          }}
        />
      </Pane>
      <Pane on={tab === 'tools'}>
        <ToolsPane read={read} wanted={wanted} back={at.view ?? null} />
      </Pane>
    </Shell>
  );
}

function AgentCard({ status }: Readonly<{ status: AgentStatus }>) {
  const router = useRouter();
  const agent = AGENT[status.agent];
  const brand = BRANDS[status.agent]!;
  const connected = status.connectedAt !== null;
  const [editing, setEditing] = useState(!connected);
  const [secret, setSecret] = useState('');
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const date = new Intl.DateTimeFormat(getLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone(),
  });
  const fieldId = `secret-${status.agent}`;

  async function connect(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await sendJson('PUT', `/v1/agents/${status.agent}`, { secret }).catch(
      () => null,
    );
    setBusy(false);
    if (!response) return setProblem(m.error_network());
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      return setProblem((PROBLEM[body?.error?.code ?? ''] ?? m.error_network)());
    }
    setSecret('');
    setEditing(false);
    await router.invalidate();
  }

  async function disconnect() {
    if (!confirming) return setConfirming(true);
    setBusy(true);
    await sendJson('DELETE', `/v1/agents/${status.agent}`).catch(() => null);
    setBusy(false);
    setConfirming(false);
    setEditing(true);
    await router.invalidate();
  }

  return (
    <section className="box" aria-labelledby={`agent-${status.agent}`}>
      <header className="box-h">
        <span className="agent-logo" aria-hidden="true">
          <Icon name={brand.icon} />
        </span>
        <h2 id={`agent-${status.agent}`}>{brand.name}</h2>
        <span className="sp" />
        <span className={connected ? 'state ok' : 'state'}>
          <i aria-hidden="true" />
          {connected
            ? m.agents_connected_since({ date: date.format(new Date(status.connectedAt!)) })
            : m.agents_not_connected()}
        </span>
      </header>
      <div className="box-b agent-b">
        {connected ? <Quotas status={status} /> : null}

        {editing ? (
          <form className="agent-form" onSubmit={connect}>
            <ol className="agent-steps">
              <li>
                <span>{agent.step1()}</span>
                <CopyLine text={agent.command} />
                <p className="st-note">
                  {agent.missing()}{' '}
                  <a href={agent.installUrl()} target="_blank" rel="noreferrer">
                    {m.agents_install_guide()}
                  </a>
                </p>
              </li>
              <li>
                <label htmlFor={fieldId}>{agent.step2()}</label>
                {agent.multiline ? (
                  <textarea
                    id={fieldId}
                    className="in-ta mono"
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                    spellCheck={false}
                    autoComplete="off"
                    required
                  />
                ) : (
                  <div className="pw">
                    <input
                      id={fieldId}
                      className="in-t mono"
                      type={shown ? 'text' : 'password'}
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      spellCheck={false}
                      autoComplete="off"
                      required
                    />
                    <button
                      type="button"
                      className="pw-t"
                      aria-pressed={shown}
                      onClick={() => setShown(!shown)}
                    >
                      <Icon name={shown ? 'i-eye-off' : 'i-eye'} />
                      {shown ? m.secret_hide() : m.secret_show()}
                    </button>
                  </div>
                )}
              </li>
            </ol>
            {problem ? (
              <p className="err" role="alert">
                <Icon name="i-alert" />
                {problem}
              </p>
            ) : null}
            <div className="acts">
              <button type="submit" className="btn pri" disabled={busy || secret.trim() === ''}>
                {m.agents_connect()}
              </button>
              {connected ? (
                <button type="button" className="btn ghost" onClick={() => setEditing(false)}>
                  {m.agents_cancel()}
                </button>
              ) : null}
            </div>
          </form>
        ) : (
          <div className="acts">
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              {m.agents_replace()}
            </button>
            <button
              type="button"
              className={confirming ? 'btn danger' : 'btn ghost'}
              onClick={disconnect}
              disabled={busy}
            >
              {confirming ? m.agents_disconnect_confirm() : m.agents_disconnect()}
            </button>
            {confirming ? (
              <button type="button" className="btn ghost" onClick={() => setConfirming(false)}>
                {m.agents_cancel()}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

function Quotas({ status }: Readonly<{ status: AgentStatus }>) {
  const time = new Intl.DateTimeFormat(getLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone(),
  });
  if (status.quotas.length === 0) {
    return <p className="agent-quota-empty">{m.agents_quota_unmeasured()}</p>;
  }
  return (
    <dl className="agent-quotas">
      {status.quotas.map((quota) => (
        <div key={quota.window}>
          <dt>{(WINDOW[quota.window] ?? (() => quota.window))()}</dt>
          <dd>
            {quota.usedPercent === null ? (
              <span>{m.agents_quota_unknown()}</span>
            ) : (
              <>
                <span className="bar" aria-hidden="true">
                  <i
                    className={quota.usedPercent >= 90 ? 'neg' : undefined}
                    style={{ width: `${quota.usedPercent}%` }}
                  />
                </span>
                <span className="pct">{m.agents_quota_used({ percent: quota.usedPercent })}</span>
              </>
            )}
            {quota.resetsAt ? (
              <small>
                {m.agents_quota_resets({ date: time.format(new Date(quota.resetsAt)) })}
              </small>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
