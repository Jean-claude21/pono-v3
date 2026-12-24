import { useEffect, useId, useState } from 'react';
import { Icon } from '@pono/design';
import {
  TOOL_CATEGORIES,
  type StackResponse,
  type ToolCategory,
  type ToolsResponse,
} from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { CATEGORY_LABEL, PLACE_LABEL, placeName, problemText, STACK_NOTE } from './labels.ts';
import { ToolLogo } from './ToolLogo.tsx';
import type { useStack } from './useStack.ts';
import { send, type useTools } from './useTools.ts';

type Entry = StackResponse['stack'][number];

/** The person's default tool for each need: a new project takes them all (spec 046). */
export function StackPane({
  read,
  own,
  shown,
  onLink,
}: Readonly<{
  read: ReturnType<typeof useTools>;
  own: ReturnType<typeof useStack>;
  /** On screen: an account may have been linked in the tab beside. */
  shown: boolean;
  /** Goes to where this kind of account is linked. */
  onLink: (kind: string) => void;
}>) {
  const { tools } = read;
  const { stack, load } = own;
  useEffect(() => {
    if (shown) void load();
  }, [shown, load]);
  if (!tools || !stack)
    return (
      <p className="box pg-empty" role="status">
        {read.failed || own.failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  return (
    <>
      <p className="msg">{m.stack_intro()}</p>
      <div className="box">
        {TOOL_CATEGORIES.map((category) => (
          <Need
            key={category}
            category={category}
            entry={stack.find((s) => s.category === category)}
            tools={tools}
            onChanged={load}
            onLink={onLink}
          />
        ))}
      </div>
      <p className="st-note">{m.stack_note()}</p>
    </>
  );
}

function Need({
  category,
  entry,
  tools,
  onChanged,
  onLink,
}: Readonly<{
  category: ToolCategory;
  entry: Entry | undefined;
  tools: ToolsResponse;
  onChanged: () => Promise<void>;
  onLink: (kind: string) => void;
}>) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  // What was pressed shows at once, before the server has answered.
  const [pressed, setPressed] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const kinds = tools.kinds.filter((k) => k.categories.includes(category));
  const kind = pressed ?? entry?.kind ?? '';
  const name = kinds.find((k) => k.id === kind)?.name ?? kind;

  async function save(
    body: { kind: string } & Partial<Record<'tool' | 'place' | 'sender', string>>,
  ) {
    setBusy(true);
    setPressed(body.kind);
    setProblem(null);
    const path = `/v1/stack/${category}`;
    const code = body.kind ? await send('PUT', path, body) : await send('DELETE', path);
    await onChanged();
    setProblem(code);
    setPressed(null);
    setBusy(false);
  }

  return (
    <div className="rl-r">
      <div className="rl-t">
        <b id={`${id}-t`}>{CATEGORY_LABEL[category]()}</b>
        <small>{STACK_NOTE[category]()}</small>
      </div>
      <div className="rl-m">
        <div className="rl-c" role="radiogroup" aria-labelledby={`${id}-t`} aria-busy={busy}>
          {[...kinds, null].map((k) => (
            <label key={k?.id ?? ''} className={kind === (k?.id ?? '') ? 'on' : undefined}>
              <input
                type="radio"
                className="sr"
                name={`${id}-kind`}
                checked={kind === (k?.id ?? '')}
                onChange={() => void save({ kind: k?.id ?? '' })}
              />
              {k ? <ToolLogo kind={k.id} /> : null}
              {k ? k.name : category === 'database' ? m.database_pono() : m.stack_none()}
            </label>
          ))}
          {entry?.needs === 'link' && !pressed ? (
            <button type="button" className="lnk" onClick={() => onLink(entry.kind)}>
              {m.stack_link({ name })}
            </button>
          ) : null}
        </div>
        {entry && !pressed ? (
          <Details
            key={`${entry.kind} ${entry.tool} ${entry.sender}`}
            category={category}
            entry={entry}
            accounts={tools.accounts.filter((a) => a.kind === entry.kind)}
            busy={busy}
            onSave={(more) => void save({ kind: entry.kind, ...more })}
          />
        ) : null}
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{problemText(problem)}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Which account, where in it, from which address: only what is not already plain. */
function Details({
  category,
  entry,
  accounts,
  busy,
  onSave,
}: Readonly<{
  category: ToolCategory;
  entry: Entry;
  accounts: ToolsResponse['accounts'];
  busy: boolean;
  onSave: (more: { tool: string; place?: string; sender?: string }) => void;
}>) {
  const id = useId();
  const [sender, setSender] = useState(entry.sender ?? '');
  const account = accounts.find((a) => a.id === entry.tool);
  const fresh = account?.places.filter((p) => p.fresh) ?? [];
  const places = fresh.length ? fresh : (account?.places ?? []);
  const mail = category === 'email';
  if (accounts.length < 2 && (!account || (!mail && places.length < 2))) return null;
  return (
    <form
      className="rl-d"
      onSubmit={(e) => {
        e.preventDefault();
        if (account) onSave({ tool: account.id, sender: sender.trim() });
      }}
    >
      {accounts.length > 1 ? (
        <Choice
          label={m.tool_account()}
          value={account?.id ?? ''}
          rows={accounts.map((a) => ({ id: a.id, name: a.label }))}
          busy={busy}
          onChange={(tool) => onSave({ tool })}
        />
      ) : null}
      {account && mail ? (
        <>
          <label className="kfil" htmlFor={id}>
            <span>{m.stack_sender()}</span>
            <input
              id={id}
              className="in-t"
              type="email"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder={account.places[0] ? `contact@${account.places[0].name}` : ''}
              autoComplete="off"
              required
            />
          </label>
          <button
            type="submit"
            className="btn"
            disabled={busy || !sender.trim() || sender.trim() === entry.sender}
          >
            {m.skill_save()}
          </button>
        </>
      ) : null}
      {account && !mail && places.length > 1 ? (
        <Choice
          label={PLACE_LABEL[category]()}
          value={entry.place ?? ''}
          rows={places.map((p) => ({ id: p.id, name: placeName(p) }))}
          busy={busy}
          onChange={(place) => onSave({ tool: account.id, place })}
        />
      ) : null}
    </form>
  );
}

function Choice({
  label,
  value,
  rows,
  busy,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  rows: { id: string; name: string }[];
  busy: boolean;
  onChange: (id: string) => void;
}>) {
  return (
    <label className="kfil">
      <span>{label}</span>
      <select
        className="sel"
        value={value}
        disabled={busy}
        onChange={(e) => onChange(e.target.value)}
      >
        {value ? null : (
          <option value="" disabled>
            {m.stack_pick()}
          </option>
        )}
        {rows.map((row) => (
          <option key={row.id} value={row.id}>
            {row.name}
          </option>
        ))}
      </select>
    </label>
  );
}
