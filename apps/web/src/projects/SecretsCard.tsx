import { zone } from '@/shell/zone.ts';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import type { AppSecret, SecretRequest, SecretsResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import { NextDecision, useAfter } from '@/inbox/NextDecision.tsx';
import { keyName } from '@/inbox/waiting.ts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';

type Scope = AppSecret['scope'];

const PROBLEM: Record<string, () => string> = {
  secret_name_invalid: m.secrets_error_name,
  secret_name_reserved: m.secrets_error_reserved,
  secret_value_empty: m.secrets_error_empty,
  secret_value_too_long: m.secrets_error_too_long,
  secret_value_invalid: m.secrets_error_invalid,
  secret_host_invalid: m.secrets_error_host,
  secrets_full: m.secrets_error_full,
};

const SCOPE_LABEL: Record<Scope, () => string> = {
  development: m.secrets_scope_development,
  production: m.secrets_scope_production,
};

interface Draft {
  name: string;
  scope: Scope;
  host: string;
  /** Replacing an existing secret: its name and scope are fixed. */
  replacing: boolean;
}

/**
 * The secrets of the project's application (spec 021): given here, sealed, never shown again;
 * replaced or removed. What the agent or the assistant asked for comes first.
 */
export function SecretsCard({ slug }: Readonly<{ slug: string }>) {
  const [read, setRead] = useState<SecretsResponse | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // A key asked for was given or set aside: once none is left, what to decide next (038b).
  const [settled, setSettled] = useState(false);
  const base = `/v1/projects/${slug}/secrets`;

  async function load() {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    if (response?.ok) setRead((await response.json()) as SecretsResponse);
  }
  useEffect(() => {
    void load();
  }, [base]);

  const secrets = read?.secrets ?? [];
  const requests = read?.requests ?? [];
  const after = useAfter(settled && read?.requests.length === 0, slug, `/projects/${slug}`);
  const full = read ? secrets.length >= read.limit : false;
  const date = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeZone: zone() });

  return (
    <section id="secrets" className="box secrets" aria-labelledby="secrets-h">
      <header className="box-h">
        <h2 id="secrets-h">{m.secrets_title()}</h2>
        {read ? <span className="sub">{String(secrets.length)}</span> : null}
        <span className="sp" />
        {draft ? null : (
          <button
            type="button"
            className="btn"
            disabled={!read || full}
            onClick={() => setDraft({ name: '', scope: 'development', host: '', replacing: false })}
          >
            <Icon name="i-plus" />
            {m.secrets_add()}
          </button>
        )}
      </header>
      <div className="box-b secrets-b">
        <p className="st-note">{m.secrets_note()}</p>
        {requests.length ? (
          <ul className="sec-asked" aria-label={m.secrets_asked()}>
            {requests.map((request) => (
              <Asked
                key={request.id}
                request={request}
                base={base}
                onGive={() =>
                  setDraft({
                    name: request.name,
                    scope: request.scope,
                    host: request.host ?? '',
                    replacing: false,
                  })
                }
                onDismissed={() => {
                  setSettled(true);
                  void load();
                }}
              />
            ))}
          </ul>
        ) : null}
        <NextDecision after={after} />
        {draft ? (
          <SecretForm
            key={`${draft.name}:${draft.scope}`}
            base={base}
            draft={draft}
            onCancel={() => setDraft(null)}
            onSaved={() => {
              if (requests.some((r) => r.name === draft.name)) setSettled(true);
              setDraft(null);
              void load();
            }}
          />
        ) : null}
        {secrets.length ? (
          <ul className="sec-list">
            {secrets.map((secret) => (
              <SecretRow
                key={`${secret.name}:${secret.scope}`}
                base={base}
                secret={secret}
                updated={date.format(new Date(secret.updatedAt))}
                onReplace={() =>
                  setDraft({
                    name: secret.name,
                    scope: secret.scope,
                    host: secret.host ?? '',
                    replacing: true,
                  })
                }
                onRemoved={() => void load()}
              />
            ))}
          </ul>
        ) : read && !draft && !requests.length ? (
          <p className="st-note">{m.secrets_empty()}</p>
        ) : null}
      </div>
    </section>
  );
}

/** A key Pono knows is said in the person's words, its technical name beside it (spec 038b). */
function KeyName({ name }: Readonly<{ name: string }>) {
  const plain = keyName(name);
  return (
    <>
      {plain ? <b className="sec-plain">{plain}</b> : null}
      <code className="sec-name">{name}</code>
    </>
  );
}

function Asked({
  request,
  base,
  onGive,
  onDismissed,
}: Readonly<{
  request: SecretRequest;
  base: string;
  onGive: () => void;
  onDismissed: () => void;
}>) {
  const [busy, setBusy] = useState(false);
  return (
    <li className="sec-ask">
      <div className="sec-ask-t">
        <span className="state">
          <i aria-hidden="true" />
          {request.source === 'agent' ? m.secrets_asked_agent() : m.secrets_asked_assistant()}
        </span>
        <KeyName name={request.name} />
        {request.scope === 'production' ? (
          <span className="sec-scope">{SCOPE_LABEL.production()}</span>
        ) : null}
      </div>
      {request.reason ? <p className="sec-reason">{request.reason}</p> : null}
      {request.name === 'MAIL_API_KEY' ? (
        <p className="st-note">
          {m.secrets_from_tool()} <a href="?tab=tools&view=tools">{m.secrets_from_tool_link()}</a>
        </p>
      ) : null}
      <div className="acts">
        <button type="button" className="btn pri" onClick={onGive}>
          {m.secrets_give()}
        </button>
        <button
          type="button"
          className="btn ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await sendJson('DELETE', `${base}/requests/${request.id}`).catch(() => null);
            setBusy(false);
            onDismissed();
          }}
        >
          {m.secrets_dismiss()}
        </button>
      </div>
    </li>
  );
}

function SecretForm({
  base,
  draft,
  onCancel,
  onSaved,
}: Readonly<{ base: string; draft: Draft; onCancel: () => void; onSaved: () => void }>) {
  const id = useId();
  const [name, setName] = useState(draft.name);
  const [scope, setScope] = useState<Scope>(draft.scope);
  const [host, setHost] = useState(draft.host);
  const [value, setValue] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await sendJson('PUT', `${base}/${encodeURIComponent(name.trim())}`, {
      value,
      scope,
      host,
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) {
      setValue('');
      return onSaved();
    }
    const body = (await response?.json().catch(() => null)) as { error?: { code?: string } } | null;
    setProblem((PROBLEM[body?.error?.code ?? ''] ?? m.secrets_error_failed)());
  }

  return (
    <form className="sec-form" onSubmit={(e) => void submit(e)} autoComplete="off">
      <div className="field">
        <label htmlFor={`${id}-name`}>{m.secrets_name()}</label>
        <input
          id={`${id}-name`}
          className="in-t mono"
          value={name}
          readOnly={draft.replacing}
          onChange={(e) => setName(e.target.value.toUpperCase().replace(/[\s-]/g, '_'))}
          placeholder={m.secrets_name_placeholder()}
          spellCheck={false}
          autoComplete="off"
          maxLength={64}
          required
        />
      </div>
      <div className="field">
        <label htmlFor={`${id}-value`}>
          {draft.replacing ? m.secrets_value_new() : m.secrets_value()}
        </label>
        <div className="pw">
          <input
            id={`${id}-value`}
            className="in-t mono"
            type={shown ? 'text' : 'password'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            spellCheck={false}
            autoComplete="new-password"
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
      </div>
      <div className="field">
        <label htmlFor={`${id}-host`}>{m.secrets_host()}</label>
        <input
          id={`${id}-host`}
          className="in-t mono"
          value={host}
          onChange={(e) => setHost(e.target.value)}
          placeholder={m.secrets_host_placeholder()}
          spellCheck={false}
          autoComplete="off"
          aria-describedby={`${id}-host-hint`}
        />
        <p id={`${id}-host-hint`} className="st-note">
          {m.secrets_host_hint()}
        </p>
      </div>
      <div className="field">
        <span className="field-l" id={`${id}-scope`}>
          {m.secrets_scope()}
        </span>
        <div className="seg" role="radiogroup" aria-labelledby={`${id}-scope`}>
          {(['development', 'production'] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={scope === s}
              className={scope === s ? 'on' : undefined}
              disabled={draft.replacing}
              onClick={() => setScope(s)}
            >
              {SCOPE_LABEL[s]()}
            </button>
          ))}
        </div>
        <p className="st-note">
          {scope === 'development'
            ? m.secrets_scope_development_hint()
            : m.secrets_scope_production_hint()}
        </p>
      </div>
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{problem}</span>
        </p>
      ) : null}
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy || !name.trim() || !value.trim()}>
          {draft.replacing ? m.secrets_replace_save() : m.secrets_save()}
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>
          {m.secrets_cancel()}
        </button>
      </div>
    </form>
  );
}

function SecretRow({
  base,
  secret,
  updated,
  onReplace,
  onRemoved,
}: Readonly<{
  base: string;
  secret: AppSecret;
  updated: string;
  onReplace: () => void;
  onRemoved: () => void;
}>) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <li className="sec-row">
      <div className="sec-row-t">
        <KeyName name={secret.name} />
        <span className="sec-scope">{SCOPE_LABEL[secret.scope]()}</span>
        <span className="sp" />
        <span className="sec-sealed">
          <Icon name="i-shield" />
          {m.secrets_sealed({ date: updated })}
        </span>
      </div>
      {secret.host ? (
        <p className="sec-host">{m.secrets_host_line({ host: secret.host })}</p>
      ) : null}
      <div className="acts">
        {confirm ? (
          <>
            <button
              type="button"
              className="btn danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await sendJson(
                  'DELETE',
                  `${base}/${encodeURIComponent(secret.name)}?scope=${secret.scope}`,
                ).catch(() => null);
                setBusy(false);
                onRemoved();
              }}
            >
              {m.secrets_remove_confirm()}
            </button>
            <button type="button" className="btn ghost" onClick={() => setConfirm(false)}>
              {m.secrets_cancel()}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn" onClick={onReplace}>
              {m.secrets_replace()}
            </button>
            <button type="button" className="btn ghost" onClick={() => setConfirm(true)}>
              {m.secrets_remove()}
            </button>
          </>
        )}
      </div>
      {confirm ? <p className="st-note">{m.secrets_remove_note()}</p> : null}
    </li>
  );
}
