import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { CODE_BRAND, Icon } from '@pono/design';
import {
  TOOL_CATEGORIES,
  type ProjectSheetResponse,
  type ProjectToolsResponse,
  type ToolAccount,
  type ToolCategory,
  type ToolsResponse,
} from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { CopyLine } from '@/shell/CopyLine.tsx';
import { AgentReads } from './AgentReads.tsx';
import {
  bellHelp,
  CATEGORY_LABEL,
  PLACE_LABEL,
  placeName,
  planHelp,
  problemText,
} from './labels.ts';
import { ProjectServers } from './ProjectServers.tsx';
import { ToolLogo } from './ToolLogo.tsx';
import { send, useTools } from './useTools.ts';

type Choice = ProjectToolsResponse['choices'][number];

/** The outside tools of one project: one line per category, one choice each (spec 038d). */
export function ProjectTools({
  slug,
  repository,
  onChanged,
}: Readonly<{
  slug: string;
  repository: ProjectSheetResponse['steps'][number];
  /** The application's keys changed with the choice. */
  onChanged: () => void;
}>) {
  const { tools, failed, load: loadTools } = useTools();
  const [chosen, setChosen] = useState<ProjectToolsResponse | null>(null);
  const [broken, setBroken] = useState(false);
  const base = `/v1/projects/${slug}/tools`;
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setBroken(!response?.ok);
    if (response?.ok) setChosen((await response.json()) as ProjectToolsResponse);
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);

  if (!tools || !chosen)
    return (
      <p className="box pg-empty" role="status">
        {failed || broken ? m.error_network() : m.tools_loading()}
      </p>
    );
  return (
    <>
      <section className="box" aria-labelledby="project-tools">
        <header className="box-h">
          <h2 id="project-tools">{m.project_tools_title()}</h2>
          <span className="sp" />
          <a className="btn ghost" href="/connections?tab=tools">
            {m.project_tools_accounts()}
          </a>
        </header>
        <ul className="box-b otl">
          <li className="otl-r">
            <ToolLogo kind={CODE_BRAND} />
            <span className="otl-t">
              <b>{m.tool_code()}</b>
              <small>{repository.externalId}</small>
            </span>
            <span className="state ok">
              <i aria-hidden="true" />
              {m.tool_state_linked()}
            </span>
          </li>
          {TOOL_CATEGORIES.map((category) => (
            <Line
              key={category}
              category={category}
              base={base}
              accounts={tools.accounts.filter((a) => a.categories.includes(category))}
              choice={chosen.choices.find((c) => c.category === category)}
              missed={chosen.missed.find((x) => x.category === category)}
              kinds={tools.kinds}
              onChanged={async () => {
                // A choice may have made something new in the account.
                await Promise.all([load(), loadTools()]);
                onChanged();
              }}
            />
          ))}
        </ul>
        {chosen.choices.some((c) =>
          tools.accounts.some(
            (a) => a.id === c.tool && tools.kinds.find((k) => k.id === a.kind)?.reads.length,
          ),
        ) ? (
          <div className="box-b">
            <p className="st-note">{m.tool_agent_note()}</p>
          </div>
        ) : null}
      </section>
      <ProjectServers slug={slug} accounts={tools.accounts} />
    </>
  );
}

function Line({
  category,
  base,
  accounts,
  choice,
  missed,
  kinds,
  onChanged,
}: Readonly<{
  category: ToolCategory;
  base: string;
  accounts: ToolAccount[];
  choice: Choice | undefined;
  /** The stack's tool it did not get (spec 046). */
  missed: ProjectToolsResponse['missed'][number] | undefined;
  kinds: ToolsResponse['kinds'];
  onChanged: () => Promise<void>;
}>) {
  const [mode, setMode] = useState<'rest' | 'choose' | 'leave'>('rest');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const account = accounts.find((a) => a.id === choice?.tool);
  const place = account?.places.find((p) => p.id === choice?.place)?.name;
  const label = CATEGORY_LABEL[category]();

  const proposed = kinds.find((k) => k.id === missed?.kind)?.name ?? missed?.kind ?? '';

  async function takeAgain() {
    setBusy(true);
    await send('POST', `${base}/${category}/stack`, {});
    await onChanged();
    setBusy(false);
  }
  async function leave() {
    setBusy(true);
    const code = await send('DELETE', `${base}/${category}`);
    setBusy(false);
    setProblem(code);
    if (code) return;
    setMode('rest');
    await onChanged();
  }

  return (
    <li className="otl-r">
      {account ? (
        <ToolLogo kind={account.kind} />
      ) : (
        <span className="agent-logo" aria-hidden="true">
          <Icon name={ICON[category]} />
        </span>
      )}
      <span className="otl-t">
        <b>{label}</b>
        <small>
          {account
            ? [account.label, choice?.sender ?? place].filter(Boolean).join(' · ')
            : EMPTY[category]()}
        </small>
      </span>
      {account || category === 'database' ? (
        <span className={account?.problem ? 'state bad' : 'state ok'}>
          <i aria-hidden="true" />
          {account?.problem ? m.tool_state_problem() : m.tool_state_linked()}
        </span>
      ) : accounts.length ? (
        mode === 'rest' ? (
          <button
            type="button"
            className="btn"
            aria-label={`${m.tool_choose()} (${label})`}
            onClick={() => setMode('choose')}
          >
            {m.tool_choose()}
          </button>
        ) : null
      ) : (
        <a
          className="btn"
          href="/connections?tab=tools"
          aria-label={`${m.tool_link_account()} (${label})`}
        >
          {m.tool_link_account()}
        </a>
      )}
      {missed && !account && mode === 'rest' ? (
        <div className="otl-m">
          <p className="otl-w">
            {m.stack_missed({ name: proposed, reason: problemText(missed.problem) })}
          </p>
          <div className="acts">
            <button type="button" className="btn" disabled={busy} onClick={() => void takeAgain()}>
              {busy ? m.tool_trying() : m.stack_retry({ name: proposed })}
            </button>
            <a className="btn ghost" href="/connections?tab=stack">
              {m.stack_open()}
            </a>
          </div>
        </div>
      ) : null}
      {account || mode !== 'rest' || category === 'database' ? (
        <div className="otl-m">
          {account?.problem ? (
            <p className="otl-w">
              {problemText(account.problem)}{' '}
              <a href="/connections?tab=tools">{m.tool_see_account()}</a>
            </p>
          ) : null}
          {account && choice && mode === 'rest' ? (
            <AgentReads
              path={`${base}/${category}/agent`}
              reads={kinds.find((k) => k.id === account.kind)?.reads ?? []}
              on={choice.agentReads}
              onChanged={onChanged}
            />
          ) : null}
          {category === 'database' ? (
            <p className="st-note">{m.tool_database_fixed()}</p>
          ) : mode === 'choose' ? (
            <ChooseForm
              category={category}
              base={base}
              accounts={accounts}
              choice={choice}
              onClose={() => setMode('rest')}
              onSaved={async () => {
                setMode('rest');
                await onChanged();
              }}
            />
          ) : (
            <>
              {category === 'email' ? <p className="st-note">{m.tool_email_given()}</p> : null}
              {category === 'hosting' ? <p className="st-note">{m.tool_hosting_kept()}</p> : null}
              {category === 'payment' && account && choice ? (
                <Payments
                  account={account}
                  choice={choice}
                  name={kinds.find((k) => k.id === account.kind)?.name ?? ''}
                />
              ) : null}
              {category === 'errors' ? (
                <p className="st-note">
                  {m.tool_errors_sent()}{' '}
                  {choice?.page ? (
                    <a className="lnk" href={choice.page} target="_blank" rel="noreferrer">
                      {m.tool_errors_see({
                        name: kinds.find((k) => k.id === account?.kind)?.name ?? '',
                      })}
                    </a>
                  ) : null}
                </p>
              ) : null}
              {category === 'audience' ? (
                <p className="st-note">
                  {m.tool_audience_sent()}{' '}
                  {choice?.page ? (
                    <a className="lnk" href={choice.page} target="_blank" rel="noreferrer">
                      {m.measures_see({
                        name: kinds.find((k) => k.id === account?.kind)?.name ?? '',
                      })}
                    </a>
                  ) : null}
                </p>
              ) : null}
              {mode === 'leave' ? <p className="otl-w">{LEAVE[category]()}</p> : null}
              {problem ? (
                <p className="err" role="alert">
                  <Icon name="i-alert" />
                  <span>{problemText(problem)}</span>
                </p>
              ) : null}
              <div className="acts">
                {mode === 'leave' ? (
                  <>
                    <button
                      type="button"
                      className="btn danger"
                      disabled={busy}
                      onClick={() => void leave()}
                    >
                      {m.tool_leave_confirm()}
                    </button>
                    <button type="button" className="btn ghost" onClick={() => setMode('rest')}>
                      {m.agents_cancel()}
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn ghost" onClick={() => setMode('choose')}>
                      {m.tool_change()}
                    </button>
                    <button type="button" className="btn ghost" onClick={() => setMode('leave')}>
                      {m.tool_leave()}
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}

/** Which money each version takes, and the address the tool must call when Pono cannot add it. */
function Payments({
  account,
  choice,
  name,
}: Readonly<{ account: ToolAccount; choice: Choice; name: string }>) {
  const todo = choice.bells.filter((b) => !b.set);
  return (
    <>
      <p className="st-note">
        {account.modes.includes('live') ? m.tool_payment_both() : m.tool_payment_test_only()}{' '}
        {choice.page ? (
          <a className="lnk" href={choice.page} target="_blank" rel="noreferrer">
            {m.tool_payment_see({ name })}
          </a>
        ) : null}
      </p>
      {todo.length ? (
        <p className="st-note">
          {m.tool_payment_bell({ name })} {bellHelp(account.kind)}
        </p>
      ) : null}
      {todo.map((b) => {
        const version = b.scope === 'production' ? m.tool_bell_live() : m.tool_bell_test();
        return (
          <div key={b.scope} className="otl-bell">
            <span className="st-note">{version}</span>
            <CopyLine text={b.url} label={version} />
          </div>
        );
      })}
    </>
  );
}

const ICON = {
  hosting: 'i-store',
  database: 'i-box',
  email: 'i-msg',
  payment: 'i-card',
  errors: 'i-alert',
  audience: 'i-chart',
} as const;
const EMPTY: Record<ToolCategory, () => string> = {
  hosting: m.tool_none_hosting,
  database: m.tool_none_database,
  email: m.tool_none_email,
  payment: m.tool_none_payment,
  errors: m.tool_none_errors,
  audience: m.tool_none_audience,
};
/** What happens when the project stops using its account. */
const LEAVE = {
  hosting: m.tool_leave_hosting,
  email: m.tool_leave_email,
  payment: m.tool_leave_payment,
  errors: m.tool_leave_errors,
  audience: m.tool_leave_audience,
};

const NO_PLACE = {
  hosting: m.tool_no_place,
  email: m.tool_no_domain,
  payment: m.tool_no_place,
  errors: m.tool_no_team,
  audience: m.tool_no_place,
};

function ChooseForm({
  category,
  base,
  accounts,
  choice,
  onClose,
  onSaved,
}: Readonly<{
  category: Exclude<ToolCategory, 'database'>;
  base: string;
  accounts: ToolAccount[];
  choice: Choice | undefined;
  onClose: () => void;
  onSaved: () => Promise<void>;
}>) {
  const id = useId();
  const [tool, setTool] = useState(choice?.tool ?? accounts[0]!.id);
  const account = accounts.find((a) => a.id === tool) ?? accounts[0]!;
  const [place, setPlace] = useState(choice?.place ?? account.places[0]?.id ?? '');
  const placeId = account.places.some((p) => p.id === place)
    ? place
    : (account.places[0]?.id ?? '');
  const domain = account.places.find((p) => p.id === placeId)?.name ?? '';
  const [mailbox, setMailbox] = useState(choice?.sender?.split('@')[0] ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const code = await send('PUT', `${base}/${category}`, {
      tool: account.id,
      place: placeId,
      ...(category === 'email' ? { sender: `${mailbox.trim()}@${domain}` } : {}),
    });
    setBusy(false);
    if (code) return setProblem(code);
    await onSaved();
  }

  return (
    <form className="agent-form" onSubmit={(e) => void submit(e)}>
      <div className="otl-f">
        <div className="field">
          <label htmlFor={`${id}-tool`}>{m.tool_account()}</label>
          <select
            id={`${id}-tool`}
            className="in-t"
            value={account.id}
            onChange={(e) => setTool(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
        {category === 'email' && account.places.length ? (
          <div className="field">
            <label htmlFor={`${id}-mailbox`}>{m.tool_mailbox()}</label>
            <input
              id={`${id}-mailbox`}
              className="in-t"
              value={mailbox}
              onChange={(e) => setMailbox(e.target.value.replace(/[\s@]/g, ''))}
              placeholder={m.tool_mailbox_placeholder()}
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              required
            />
          </div>
        ) : null}
        {account.places.length && category !== 'payment' ? (
          <div className="field">
            <label htmlFor={`${id}-place`}>{PLACE_LABEL[category]()}</label>
            <select
              id={`${id}-place`}
              className="in-t"
              value={placeId}
              onChange={(e) => setPlace(e.target.value)}
            >
              {account.places.map((p) => (
                <option key={p.id} value={p.id}>
                  {category === 'email' ? `@${p.name}` : placeName(p)}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      {account.places.length ? null : <p className="otl-w">{NO_PLACE[category]()}</p>}
      {category === 'email' ? <p className="st-note">{m.tool_email_plan()}</p> : null}
      {category === 'errors' ? <p className="st-note">{m.tool_errors_plan()}</p> : null}
      {category === 'payment' ? <p className="st-note">{m.tool_payment_plan()}</p> : null}
      {category === 'audience' ? (
        <p className="st-note">
          {m.tool_audience_plan()} {planHelp(account.kind)}
        </p>
      ) : null}
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{problemText(problem)}</span>
        </p>
      ) : null}
      <div className="acts">
        <button
          type="submit"
          className="btn pri"
          disabled={busy || !placeId || (category === 'email' && !mailbox.trim())}
        >
          {busy ? m.tool_saving() : m.tool_use()}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          {m.agents_cancel()}
        </button>
      </div>
    </form>
  );
}
