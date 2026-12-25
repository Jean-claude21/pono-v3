import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import { TOOL_CATEGORIES, type ToolAccount, type ToolsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { Views } from '@/shell/Tabs.tsx';
import { zone } from '@/shell/zone.ts';
import { CATEGORY_LABEL, CATEGORY_NOTE, keyHelp, problemText, isProblem } from './labels.ts';
import { ServerLogo, ToolLogo } from './ToolLogo.tsx';
import { send, signInPage, type useTools } from './useTools.ts';

type Kind = ToolsResponse['kinds'][number];

/** The person's own accounts at outside tools, by category (spec 038d). */
export function ToolsPane({
  read,
  wanted = null,
  back = null,
}: Readonly<{
  read: ReturnType<typeof useTools>;
  /** The kind of account to link, when the person comes from somewhere that asks for one. */
  wanted?: { kind: string } | null;
  /** How a sign-in at a server ended, when the person comes back from it. */
  back?: string | null;
}>) {
  const { tools, failed, load } = read;
  const [linking, setLinking] = useState<Kind | null>(null);
  useEffect(() => {
    const kind = tools?.kinds.find((k) => k.id === wanted?.kind);
    if (kind) setLinking(kind);
    // Each time it is asked for, and not each time the accounts are read again.
  }, [wanted]);
  if (!tools)
    return (
      <p className="box pg-empty" role="status">
        {failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  return (
    <>
      <p className="msg">{m.tools_intro()}</p>
      {back === 'signed-in' ? (
        <p className="ok-line" role="status">
          <Icon name="i-check" />
          <span>{m.tool_signed_in()}</span>
        </p>
      ) : (
        <Problem code={isProblem(back) ? back : null} />
      )}
      {linking ? (
        <LinkForm
          key={linking.id}
          kind={linking}
          onClose={() => setLinking(null)}
          onLinked={() => {
            setLinking(null);
            void load();
          }}
        />
      ) : null}
      <div className="g-2">
        {TOOL_CATEGORIES.map((category) => (
          <Group
            key={category}
            id={`tools-${category}`}
            title={CATEGORY_LABEL[category]()}
            note={CATEGORY_NOTE[category]()}
            tools={tools}
            // What a kind serves is what its accounts serve.
            serves={(categories) => categories.includes(category)}
            onLink={setLinking}
            onChanged={load}
          />
        ))}
        <Group
          id="tools-servers"
          title={m.servers_title()}
          note={m.servers_note()}
          tools={tools}
          serves={(categories) => !categories.length}
          onLink={setLinking}
          onChanged={load}
        />
      </div>
      <p className="st-note">{m.tools_safety()}</p>
    </>
  );
}

/** The linked accounts of one use, and the kinds of tool that can serve it. */
function Group({
  id,
  title,
  note,
  tools,
  serves,
  onLink,
  onChanged,
}: Readonly<{
  id: string;
  title: string;
  note: string;
  tools: ToolsResponse;
  serves: (categories: ToolAccount['categories']) => boolean;
  onLink: (kind: Kind) => void;
  onChanged: () => Promise<void>;
}>) {
  const accounts = tools.accounts.filter((a) => serves(a.categories));
  return (
    <section className="box" aria-labelledby={id}>
      <header className="box-h">
        <h2 id={id}>{title}</h2>
      </header>
      <div className="box-b otl-b">
        <p className="st-note">{note}</p>
        {accounts.length ? (
          <ul className="otl">
            {accounts.map((account) => (
              <Account
                key={account.id}
                account={account}
                kind={tools.kinds.find((k) => k.id === account.kind)}
                onChanged={onChanged}
              />
            ))}
          </ul>
        ) : null}
        <ul className="otl">
          {tools.kinds
            .filter((kind) => serves(kind.categories))
            .map((kind) => (
              <li key={kind.id} className="otl-r">
                <ToolLogo kind={kind.id} />
                <span className="otl-t">
                  <b>{nameOf(kind)}</b>
                  <small>{kind.selfHosted ? m.tool_self_hosted() : m.tool_online()}</small>
                </span>
                <button
                  type="button"
                  className="btn"
                  aria-label={linkText(kind)}
                  onClick={() => onLink(kind)}
                >
                  {accounts.some((a) => a.kind === kind.id)
                    ? m.tool_link_another()
                    : m.agents_connect()}
                </button>
              </li>
            ))}
        </ul>
      </div>
    </section>
  );
}

/** A server is no brand: it is said for what it is. */
const isServer = (kind: Kind) => !kind.categories.length;
const nameOf = (kind: Kind) => (isServer(kind) ? m.server_kind() : kind.name);
const linkText = (kind: Kind) =>
  isServer(kind) ? m.server_link() : m.tool_link_named({ name: kind.name });

function KeyField({
  id,
  label = m.tool_key(),
  value,
  onChange,
  required = true,
}: Readonly<{
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="pw">
        <input
          id={id}
          className="in-t mono"
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          required={required}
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
    </div>
  );
}

function Problem({ code }: Readonly<{ code: string | null }>) {
  return code ? (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      <span>{problemText(code)}</span>
    </p>
  ) : null;
}

/** The page where the key is made; on the person's own server once its address is typed. */
function keyPage(kind: Kind, address: string | null): string | null {
  if (!kind.keyPage) return null;
  if (!kind.selfHosted) return kind.keyPage;
  const typed = (address ?? '').trim().replace(/\/+$/, '');
  const full = /^https:\/\//i.test(typed) ? typed : `https://${typed}`;
  return typed.includes('.') && URL.canParse(full) ? `${full}${kind.keyPage}` : null;
}

function KeyHelp({ kind, address }: Readonly<{ kind: Kind; address: string | null }>) {
  const page = keyPage(kind, address);
  return (
    <p className="st-note">
      {keyHelp(kind.id)}{' '}
      {page ? (
        <a href={page} target="_blank" rel="noreferrer">
          {m.tool_key_page({ name: kind.name })}
        </a>
      ) : null}
    </p>
  );
}

/** What opens the account: its key or, for a kind that also signs in, a name and a password. */
interface Opening {
  key: string;
  /** For a kind with two keys. */
  testKey: string;
  user: string;
}
const CLOSED: Opening = { key: '', testKey: '', user: '' };
const given = (opening: Opening) => Boolean(opening.key.trim() || opening.testKey.trim());

function OpeningFields({
  id,
  kind,
  address,
  value,
  onChange,
}: Readonly<{
  id: string;
  kind: Kind;
  address: string | null;
  value: Opening;
  onChange: (value: Opening) => void;
}>) {
  const [way, setWay] = useState('key');
  const byName = kind.signIn && way === 'name';
  return (
    <>
      {kind.signIn ? (
        <Views
          label={m.tool_way()}
          items={[
            { key: 'key', label: m.tool_key() },
            { key: 'name', label: m.tool_way_name() },
          ]}
          current={way}
          onSelect={(next) => {
            setWay(next);
            onChange(CLOSED);
          }}
        />
      ) : null}
      {byName ? (
        <>
          <p className="st-note">{m.tool_way_name_note({ name: kind.name })}</p>
          <div className="field">
            <label htmlFor={`${id}-user`}>{m.tool_user()}</label>
            <input
              id={`${id}-user`}
              className="in-t"
              value={value.user}
              onChange={(e) => onChange({ ...value, user: e.target.value })}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              maxLength={200}
              required
            />
          </div>
        </>
      ) : (
        <KeyHelp kind={kind} address={address} />
      )}
      {kind.testKey ? (
        <KeyField
          id={`${id}-test`}
          label={m.tool_test_key()}
          value={value.testKey}
          onChange={(testKey) => onChange({ ...value, testKey })}
          required={false}
        />
      ) : null}
      <KeyField
        id={`${id}-key`}
        {...(byName ? { label: m.tool_password() } : {})}
        {...(kind.testKey ? { label: m.tool_live_key(), required: false } : {})}
        {...(kind.keyless ? { label: m.tool_key_optional(), required: false } : {})}
        value={value.key}
        onChange={(key) => onChange({ ...value, key })}
      />
    </>
  );
}

/** The next step takes the focus once, when it appears. */
const focusOn = (element: HTMLElement | null) => element?.focus();

/** Links an account: the key is tried at the tool before it is kept. */
function LinkForm({
  kind,
  onClose,
  onLinked,
}: Readonly<{ kind: Kind; onClose: () => void; onLinked: () => void }>) {
  const id = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const [address, setAddress] = useState('');
  const [opening, setOpening] = useState(CLOSED);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [door, setDoor] = useState<{ url: string; site: string } | null>(null);
  /** A key typed meanwhile is tried instead. */
  const there = given(opening) ? null : door;
  // It opens above the list: brought into view, for the keyboard too.
  useEffect(() => title.current?.focus(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const code = await send('POST', '/v1/tools', { kind: kind.id, ...opening, address, label });
    if (code === 'tool_key_needed') {
      // No key to paste: where the server lets people sign in.
      const page = await signInPage({ kind: kind.id, address, label });
      setBusy(false);
      return 'url' in page ? setDoor(page) : setProblem(page.problem);
    }
    setBusy(false);
    if (code) return setProblem(code);
    onLinked();
  }

  return (
    <section className="box otl-form" aria-labelledby={`${id}-h`}>
      <header className="box-h">
        <ToolLogo kind={kind.id} />
        <h2 id={`${id}-h`} ref={title} tabIndex={-1}>
          {linkText(kind)}
        </h2>
      </header>
      <form className="box-b agent-form" onSubmit={(e) => void submit(e)} autoComplete="off">
        {kind.selfHosted ? (
          <div className="field">
            <label htmlFor={`${id}-address`}>{m.tool_address()}</label>
            <input
              id={`${id}-address`}
              className="in-t mono"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setDoor(null);
              }}
              placeholder={
                isServer(kind)
                  ? m.server_address_placeholder()
                  : m.tool_address_placeholder({ kind: kind.id })
              }
              spellCheck={false}
              inputMode="url"
              required
            />
          </div>
        ) : null}
        <OpeningFields
          id={id}
          kind={kind}
          address={address}
          value={opening}
          onChange={setOpening}
        />
        <div className="field">
          <label htmlFor={`${id}-label`}>{m.tool_label()}</label>
          <input
            id={`${id}-label`}
            className="in-t"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={isServer(kind) ? '' : m.tool_label_placeholder({ name: kind.name })}
            maxLength={50}
          />
        </div>
        <Problem code={problem} />
        {there ? (
          <p className="msg" role="status">
            {m.tool_sign_in_there({ site: there.site })}
          </p>
        ) : null}
        <div className="acts">
          {there ? (
            <a className="btn pri" href={there.url} ref={focusOn}>
              {m.tool_sign_in_go({ site: there.site })}
            </a>
          ) : (
            <button
              type="submit"
              className="btn pri"
              disabled={busy || !(kind.keyless || given(opening))}
            >
              {busy ? m.tool_trying() : m.tool_try_and_link()}
            </button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>
            {m.agents_cancel()}
          </button>
        </div>
      </form>
    </section>
  );
}

/** One linked account: whose it is, whether its key works, the projects that use it. */
function Account({
  account,
  kind,
  onChanged,
}: Readonly<{ account: ToolAccount; kind: Kind | undefined; onChanged: () => Promise<void> }>) {
  const id = useId();
  const [mode, setMode] = useState<'rest' | 'key' | 'remove'>('rest');
  const [opening, setOpening] = useState(CLOSED);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const date = new Intl.DateTimeFormat(getLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone(),
  });
  const path = `/v1/tools/${account.id}`;
  // Some tools only say who it is by its places.
  const places = account.places.map((p) => p.name).join(', ');
  const modes = account.modes.map((mode) =>
    mode === 'live' ? m.tool_mode_live() : m.tool_mode_test(),
  );
  const about =
    // Every site of the account: a long list that says nothing of whose it is.
    account.categories.includes('audience') && account.identity
      ? account.identity
      : [...new Set([account.identity, places, ...modes])].filter(Boolean).join(' · ');

  async function act(call: () => Promise<string | null>) {
    setBusy(true);
    setProblem(null);
    const code = await call();
    setBusy(false);
    if (code) return setProblem(code);
    setMode('rest');
    setOpening(CLOSED);
    await onChanged();
  }

  return (
    <li className="otl-r">
      {account.gestures ? (
        <ServerLogo name={`${account.label} ${account.identity}`} />
      ) : (
        <ToolLogo kind={account.kind} />
      )}
      <span className="otl-t">
        <b>{account.label}</b>
        {about === account.label ? null : <small>{about}</small>}
        {account.gestures ? (
          <small>
            {m.tool_gestures({
              read: String(account.gestures.read),
              write: String(account.gestures.write),
              remove: String(account.gestures.delete),
            })}
          </small>
        ) : null}
        {account.address ? <small className="mono">{account.address}</small> : null}
        {account.signedIn ? <small>{m.tool_signed_in_at({ site: account.signedIn })}</small> : null}
      </span>
      <span className={account.problem ? 'state bad' : 'state ok'}>
        <i aria-hidden="true" />
        {account.problem ? m.tool_state_problem() : m.tool_state_linked()}
      </span>
      <div className="otl-m">
        {account.problem ? <p className="otl-w">{problemText(account.problem)}</p> : null}
        <p className="st-note">
          {m.tool_checked({ date: date.format(new Date(account.checkedAt)) })}
          {' · '}
          {account.projects.length ? m.tool_used_by() : m.tool_unused()}{' '}
          {account.projects.map((p, i) => (
            <span key={p.slug}>
              {i ? ', ' : ''}
              <a href={`/projects/${p.slug}?tab=tools&view=tools`}>{p.name}</a>
            </span>
          ))}
        </p>
        {mode === 'key' && kind ? (
          <form
            className="agent-form"
            onSubmit={(e) => {
              e.preventDefault();
              void act(() => send('PUT', `${path}/key`, opening));
            }}
          >
            <OpeningFields
              id={id}
              kind={kind}
              address={account.address}
              value={opening}
              onChange={setOpening}
            />
            <Problem code={problem} />
            <div className="acts">
              <button type="submit" className="btn pri" disabled={busy || !given(opening)}>
                {busy ? m.tool_trying() : m.tool_try_and_replace()}
              </button>
              <button type="button" className="btn ghost" onClick={() => setMode('rest')}>
                {m.agents_cancel()}
              </button>
            </div>
          </form>
        ) : (
          <>
            <Problem code={problem} />
            {mode === 'remove' ? <p className="otl-w">{m.tool_remove_note()}</p> : null}
            <div className="acts">
              {mode === 'remove' ? (
                <>
                  <button
                    type="button"
                    className="btn danger"
                    disabled={busy}
                    onClick={() => void act(() => send('DELETE', path))}
                  >
                    {m.secrets_remove_confirm()}
                  </button>
                  <button type="button" className="btn ghost" onClick={() => setMode('rest')}>
                    {m.agents_cancel()}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={busy}
                    onClick={() => void act(() => send('POST', `${path}/check`, {}))}
                  >
                    {busy ? m.tool_trying() : m.tool_check()}
                  </button>
                  {account.signedIn ? (
                    <button
                      type="button"
                      className={account.problem ? 'btn' : 'btn ghost'}
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          const page = await signInPage({ tool: account.id });
                          if (!('url' in page)) return page.problem;
                          window.location.assign(page.url);
                          return null;
                        })
                      }
                    >
                      {m.tool_sign_in_again()}
                    </button>
                  ) : (
                    <button type="button" className="btn ghost" onClick={() => setMode('key')}>
                      {m.tool_replace_key()}
                    </button>
                  )}
                  {account.projects.length ? null : (
                    <button type="button" className="btn ghost" onClick={() => setMode('remove')}>
                      {m.secrets_remove()}
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </li>
  );
}
