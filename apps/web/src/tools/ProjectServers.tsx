import { useCallback, useEffect, useId, useState } from 'react';
import { Icon } from '@pono/design';
import {
  GESTURE_KINDS,
  GESTURE_LEVELS,
  type ProjectServersResponse,
  type ToolAccount,
} from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { AgentAsks } from './AgentAsks.tsx';
import { problemText } from './labels.ts';
import { ServerLogo } from './ToolLogo.tsx';
import { send } from './useTools.ts';

type Server = ProjectServersResponse['servers'][number];
type Kind = (typeof GESTURE_KINDS)[number];
type Level = (typeof GESTURE_LEVELS)[number];

const KIND: Record<Kind, () => string> = {
  read: m.server_read,
  write: m.server_write,
  delete: m.server_delete,
};
const LEVEL: Record<Level, () => string> = {
  open: m.server_open,
  ask: m.server_ask,
  closed: m.server_closed,
};
/** Beyond, a gesture is found by typing its name. */
const SHOWN = 12;

/** The MCP servers of one project: what its agent may do there, and what it asks (spec 048). */
export function ProjectServers({
  slug,
  accounts,
}: Readonly<{ slug: string; accounts: ToolAccount[] }>) {
  const id = useId();
  const base = `/v1/projects/${slug}/servers`;
  const [read, setRead] = useState<ProjectServersResponse | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const linked = accounts.filter((a) => a.gestures);
  const free = linked.filter((a) => !read?.servers.some((s) => s.tool === a.id));
  const [picked, setPicked] = useState('');
  const wanted = free.find((a) => a.id === picked) ?? free[0];

  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    if (response?.ok) setRead((await response.json()) as ProjectServersResponse);
    else setProblem('failed');
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(method: 'PUT' | 'DELETE', tool: string, body?: unknown) {
    setBusy(true);
    const code = await send(method, `${base}/${tool}`, body);
    setProblem(code);
    await load();
    setBusy(false);
  }

  return (
    <>
      {read ? <AgentAsks slug={slug} asks={read.asks} onChanged={load} /> : null}
      <section className="box" aria-labelledby={`${id}-h`}>
        <header className="box-h">
          <h2 id={`${id}-h`}>{m.servers_title()}</h2>
        </header>
        <div className="box-b otl-b">
          <p className="st-note">{m.project_servers_intro()}</p>
          {problem ? (
            <p className="err" role="alert">
              <Icon name="i-alert" />
              <span>{problemText(problem)}</span>
            </p>
          ) : null}
          {read?.servers.length ? (
            <ul className="otl">
              {read.servers.map((server) => (
                <Line
                  key={server.tool}
                  server={server}
                  account={accounts.find((a) => a.id === server.tool)}
                  busy={busy}
                  onChange={(change) => act('PUT', server.tool, change)}
                  onClose={() => act('DELETE', server.tool)}
                />
              ))}
            </ul>
          ) : null}
          {wanted ? (
            <div className="srv-add">
              <div className="field">
                <label htmlFor={`${id}-add`}>{m.server_add()}</label>
                <select
                  id={`${id}-add`}
                  className="in-t"
                  value={wanted.id}
                  onChange={(e) => setPicked(e.target.value)}
                >
                  {free.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void act('PUT', wanted.id, {})}
              >
                {m.server_add_do()}
              </button>
            </div>
          ) : linked.length ? null : (
            <div className="acts">
              <a className="btn" href="/connections?tab=tools">
                {m.server_link_first()}
              </a>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function Line({
  server,
  account,
  busy,
  onChange,
  onClose,
}: Readonly<{
  server: Server;
  account: ToolAccount | undefined;
  busy: boolean;
  onChange: (change: unknown) => Promise<void>;
  onClose: () => Promise<void>;
}>) {
  const id = useId();
  const [leaving, setLeaving] = useState(false);
  const label = account?.label ?? '';
  const kinds = GESTURE_KINDS.map((kind) => ({
    kind,
    count: server.gestures.filter((g) => g.kind === kind).length,
  })).filter((k) => k.count);
  return (
    <li className="otl-r">
      <ServerLogo name={`${label} ${account?.identity ?? ''}`} />
      <span className="otl-t">
        <b>{label}</b>
        <small className="mono">{account?.address}</small>
      </span>
      <span className={account?.problem ? 'state bad' : 'state ok'}>
        <i aria-hidden="true" />
        {account?.problem ? m.tool_state_problem() : m.tool_state_linked()}
      </span>
      <div className="otl-m">
        {account?.problem ? (
          <p className="otl-w">
            {problemText(account.problem)}{' '}
            <a href="/connections?tab=tools">{m.tool_see_account()}</a>
          </p>
        ) : null}
        {kinds.length ? (
          <div className="otl-f srv-k">
            {kinds.map(({ kind, count }) => (
              <div key={kind} className="field">
                <label htmlFor={`${id}-${kind}`}>
                  {KIND[kind]()}{' '}
                  <span className="srv-n">{m.server_count({ count: String(count) })}</span>
                </label>
                <select
                  id={`${id}-${kind}`}
                  className="in-t"
                  value={server.rules[kind]}
                  disabled={busy}
                  onChange={(e) => void onChange({ rules: { [kind]: e.target.value } })}
                >
                  {GESTURE_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {LEVEL[level]()}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        ) : (
          <p className="otl-w">{m.server_no_gesture()}</p>
        )}
        {server.gestures.length ? (
          <Gestures id={id} server={server} busy={busy} onChange={onChange} />
        ) : null}
        {leaving ? <p className="otl-w">{m.server_leave_note()}</p> : null}
        <div className="acts">
          {leaving ? (
            <>
              <button
                type="button"
                className="btn danger"
                disabled={busy}
                onClick={() => void onClose()}
              >
                {m.tool_leave_confirm()}
              </button>
              <button type="button" className="btn ghost" onClick={() => setLeaving(false)}>
                {m.agents_cancel()}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn ghost"
              aria-label={`${m.tool_leave()} (${label})`}
              onClick={() => setLeaving(true)}
            >
              {m.tool_leave()}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

const firstWords = (text: string) => {
  const first = text.split('\n')[0] ?? '';
  return first.length > 160 ? `${first.slice(0, 160).replace(/\s+\S*$/, '')}…` : first;
};

/** Each gesture, with the server's own words, and what the person allows for it alone. */
function Gestures({
  id,
  server,
  busy,
  onChange,
}: Readonly<{
  id: string;
  server: Server;
  busy: boolean;
  onChange: (change: unknown) => Promise<void>;
}>) {
  const [search, setSearch] = useState('');
  const found = server.gestures.filter((g) =>
    `${g.name} ${g.title}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const apart = server.gestures.filter((g) => g.apart).length;
  return (
    <div className="skf srv-g">
      <details>
        <summary>
          <b>{m.server_one_by_one()}</b>
          {apart ? <small>{m.server_apart({ count: String(apart) })}</small> : null}
        </summary>
        <p className="st-note">{m.server_ranked()}</p>
        {server.gestures.length > SHOWN ? (
          <div className="field">
            <label htmlFor={`${id}-search`}>{m.server_search()}</label>
            <input
              id={`${id}-search`}
              className="in-t"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              spellCheck={false}
              autoComplete="off"
            />
          </div>
        ) : null}
        <ul className="otl">
          {found.slice(0, search ? 50 : SHOWN).map((g) => (
            <li key={g.name} className="otl-r is-plain">
              <span className="otl-t">
                <b>{g.title || g.name}</b>
                <small>{firstWords(g.description)}</small>
              </span>
              <select
                className="in-t"
                aria-label={g.title || g.name}
                value={g.apart ? g.level : ''}
                disabled={busy}
                onChange={(e) =>
                  void onChange({ exceptions: { [g.name]: e.target.value || null } })
                }
              >
                <option value="">
                  {m.server_as_kind({
                    kind: KIND[g.kind](),
                    level: LEVEL[server.rules[g.kind]](),
                  })}
                </option>
                {GESTURE_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {LEVEL[level]()}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        {!search && found.length > SHOWN ? (
          <p className="st-note">{m.server_more({ count: String(found.length - SHOWN) })}</p>
        ) : null}
        {search && !found.length ? <p className="st-note">{m.server_none_found()}</p> : null}
      </details>
    </div>
  );
}
