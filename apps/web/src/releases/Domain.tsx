import { useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import type { LiveReleasesResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { Fold } from '@/shell/Fold.tsx';
import { CopyLine } from '@/shell/CopyLine.tsx';
import { send } from '@/tools/useTools.ts';
import { actionText, domainProblem, isMoving, recordText } from './labels.ts';
import { dateOf } from './parts.tsx';

type Named = NonNullable<LiveReleasesResponse['domain']>;

const STATE: Record<Named['state'], { tone: string; label: () => string }> = {
  waiting: { tone: 'state', label: m.domain_state_waiting },
  securing: { tone: 'state', label: m.domain_state_securing },
  set: { tone: 'state ok', label: m.domain_state_set },
};

/** The person's own address on what everyone sees (spec 029). */
export function Domain({
  slug,
  live,
  load,
}: Readonly<{ slug: string; live: LiveReleasesResponse; load: () => Promise<void> }>) {
  const [busy, setBusy] = useState<'use' | 'check' | 'remove' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [removing, setRemoving] = useState(false);
  const { domain } = live;
  const moving = isMoving(live.releases[0]?.state);

  async function act(name: 'use' | 'check' | 'remove') {
    setBusy(name);
    setProblem(null);
    const at = `/v1/projects/${slug}/releases/live/domain`;
    const code = await (name === 'use'
      ? send('POST', at, { name: typed })
      : name === 'check'
        ? send('POST', `${at}/check`)
        : send('DELETE', at));
    await load();
    setBusy(null);
    setProblem(code);
    if (code) return;
    setRemoving(false);
    setTyped('');
  }

  return (
    <section className="box" aria-labelledby="domain-h">
      <header className="box-h">
        <h2 id="domain-h">{m.domain_title()}</h2>
        <span className="sp" />
        {domain ? (
          <span className={STATE[domain.state].tone} role="status">
            {domain.state === 'securing' ? (
              <span className="live" aria-hidden="true" />
            ) : (
              <i aria-hidden="true" />
            )}
            {STATE[domain.state].label()}
          </span>
        ) : null}
        <Fold id="app.domain" title={m.domain_title()} />
      </header>
      <div className="box-b stack">
        {!domain ? (
          <Ask
            typed={typed}
            onType={setTyped}
            busy={busy === 'use'}
            problem={problem}
            onSubmit={(event) => {
              event.preventDefault();
              void act('use');
            }}
          />
        ) : domain.state === 'waiting' ? (
          <Records domain={domain} />
        ) : domain.state === 'securing' ? (
          <p className="msg">
            {m.domain_securing({ name: domain.name, host: live.hosting?.name ?? '' })}
          </p>
        ) : (
          <InService domain={domain} />
        )}
        {domain && problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{actionText(problem)}</span>
          </p>
        ) : null}
        {domain && removing ? (
          <>
            <p className="otl-w">
              {m.domain_remove_ask({
                host: live.hosting?.name ?? '',
                records: domain.records.map((r) => `${r.type} ${r.label}`).join(', '),
              })}
            </p>
            <div className="acts">
              <button
                type="button"
                className="btn danger"
                autoFocus
                disabled={busy !== null}
                onClick={() => void act('remove')}
              >
                {busy === 'remove' ? m.release_removing() : m.domain_remove_yes()}
              </button>
              <button type="button" className="btn ghost" onClick={() => setRemoving(false)}>
                {m.agents_cancel()}
              </button>
            </div>
          </>
        ) : domain && !moving ? (
          <div className="acts">
            {domain.state === 'waiting' ? (
              <button
                type="button"
                className="btn pri"
                disabled={busy !== null}
                onClick={() => void act('check')}
              >
                {busy === 'check' ? m.domain_checking() : m.domain_check()}
              </button>
            ) : null}
            <button type="button" className="btn ghost" onClick={() => setRemoving(true)}>
              {m.domain_remove()}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Ask({
  typed,
  onType,
  busy,
  problem,
  onSubmit,
}: Readonly<{
  typed: string;
  onType: (value: string) => void;
  busy: boolean;
  problem: string | null;
  onSubmit: (event: FormEvent) => void;
}>) {
  return (
    <form className="stack" onSubmit={onSubmit}>
      <p className="msg">{m.domain_intro()}</p>
      <div className="field">
        <label htmlFor="domain-name">{m.domain_name()}</label>
        <div className="copy-row dom-f">
          <input
            id="domain-name"
            className="in-t"
            value={typed}
            placeholder={m.domain_example()}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="url"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? 'domain-problem' : undefined}
            onChange={(event) => onType(event.target.value)}
          />
          <button type="submit" className="btn pri" disabled={busy || !typed.trim()}>
            {busy ? m.domain_checking() : m.domain_use()}
          </button>
        </div>
      </div>
      {problem ? (
        <p className="err" role="alert" id="domain-problem">
          <Icon name="i-alert" />
          <span>{actionText(problem)}</span>
        </p>
      ) : null}
    </form>
  );
}

function Records({ domain }: Readonly<{ domain: Named }>) {
  const right = domain.records.every((r) => r.state === 'ok');
  return (
    <>
      {domain.problem ? (
        <p className="err">
          <Icon name="i-alert" />
          <span>{domainProblem(domain.problem)}</span>
        </p>
      ) : null}
      <p className="msg">
        {right
          ? m.domain_records_right({ name: domain.name })
          : domain.managedBy
            ? m.domain_write_at({ name: domain.name, manager: domain.managedBy })
            : m.domain_write({ name: domain.name })}
      </p>
      <ul className="dom-l">
        {domain.records.map((record) => (
          <li key={record.name}>
            <dl>
              <div>
                <dt>{m.domain_type()}</dt>
                <dd>{record.type}</dd>
              </div>
              <div>
                <dt>{m.domain_label()}</dt>
                <dd>
                  <CopyLine text={record.label} label={m.domain_label()} />
                </dd>
              </div>
              <div>
                <dt>{m.domain_value()}</dt>
                <dd>
                  <CopyLine text={record.value} label={m.domain_value()} />
                </dd>
              </div>
            </dl>
            <p className={record.state}>
              <Icon
                name={
                  record.state === 'ok'
                    ? 'i-check'
                    : record.state === 'missing'
                      ? 'i-clock'
                      : 'i-alert'
                }
              />
              <span>{recordText(record.state, record.seen)}</span>
            </p>
          </li>
        ))}
      </ul>
      {right ? null : <p className="st-note">{m.domain_mail_note()}</p>}
      <p className="st-note">
        {right ? '' : domain.watched ? `${m.domain_watched()} ` : `${m.domain_unwatched()} `}
        {domain.checkedAt ? m.domain_checked_at({ date: dateOf(domain.checkedAt) }) : ''}
      </p>
    </>
  );
}

function InService({ domain }: Readonly<{ domain: Named }>) {
  const others = domain.records.map((r) => r.name).filter((name) => name !== domain.name);
  return (
    <>
      <dl className="sheet">
        <div>
          <dt>{m.release_address()}</dt>
          <dd>
            <a href={`https://${domain.name}`} target="_blank" rel="noreferrer">
              {domain.name}
            </a>
          </dd>
        </div>
        {others.length ? (
          <div>
            <dt>{m.domain_also()}</dt>
            <dd>{others.join(', ')}</dd>
          </div>
        ) : null}
      </dl>
      <p className="st-note">{m.domain_set_note()}</p>
    </>
  );
}
