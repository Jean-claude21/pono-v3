import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@pono/design';
import type { MemberRole, PeopleResponse } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import { memberProblem, ROLE_LABEL, ROLE_NOTE, ROLES } from '@/members/labels.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { CopyLine } from '@/shell/CopyLine.tsx';
import { zone } from '@/shell/zone.ts';
import { send } from '@/tools/useTools.ts';

const day = (at: string) =>
  new Date(at).toLocaleDateString(getLocale(), { day: 'numeric', month: 'long', timeZone: zone() });

/** Who else is on the project: roles, removing, and the link the owner sends themselves (039). */
export function PeopleCard({ slug }: Readonly<{ slug: string }>) {
  const base = `/v1/projects/${slug}/people`;
  const [read, setRead] = useState<PeopleResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const load = useCallback(async () => {
    const response = await fetch(base, { credentials: 'same-origin' }).catch(() => null);
    setFailed(!response?.ok);
    if (response?.ok) setRead((await response.json()) as PeopleResponse);
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);

  async function act(method: 'PUT' | 'DELETE', path: string, body?: unknown) {
    setBusy(true);
    setProblem(null);
    const code = await send(method, `${base}/${path}`, body);
    setProblem(code);
    setRemoving(null);
    await load();
    setBusy(false);
  }

  return (
    <section className="box" id="people" aria-labelledby="people-h">
      <header className="box-h">
        <h2 id="people-h">{m.people_title()}</h2>
      </header>
      {!read ? (
        <p className="box-b st-note" role="status">
          {failed ? m.error_network() : m.people_loading()}
        </p>
      ) : (
        <>
          <div className="box-b">
            <p className="msg">{read.members.length ? m.people_intro() : m.people_alone()}</p>
          </div>
          {read.members.length || read.invites.length ? (
            <ul className="box-b otl">
              {read.members.map((p) => (
                <li key={p.id} className="otl-r is-plain ppl-r">
                  <span className="otl-t">
                    <b>{p.login}</b>
                    <small>{m.people_since({ date: day(p.joinedAt) })}</small>
                  </span>
                  {removing === p.id ? (
                    <div className="otl-m">
                      <p className="otl-w">{m.people_remove_note({ login: p.login })}</p>
                      <div className="acts">
                        <button
                          type="button"
                          className="btn danger"
                          autoFocus
                          disabled={busy}
                          onClick={() => void act('DELETE', p.id)}
                        >
                          {m.people_remove_confirm()}
                        </button>
                        <button
                          type="button"
                          className="btn ghost"
                          onClick={() => setRemoving(null)}
                        >
                          {m.agents_cancel()}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span className="ppl-a">
                      <select
                        className="in-t"
                        aria-label={m.people_role_of({ login: p.login })}
                        value={p.role}
                        disabled={busy}
                        onChange={(e) => void act('PUT', p.id, { role: e.target.value })}
                      >
                        {ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABEL[role]()}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn ghost"
                        aria-label={m.people_remove_of({ login: p.login })}
                        disabled={busy}
                        onClick={() => setRemoving(p.id)}
                      >
                        {m.people_remove()}
                      </button>
                    </span>
                  )}
                </li>
              ))}
              {read.invites.map((i) => (
                <li key={i.id} className="otl-r is-plain ppl-r">
                  <span className="otl-t">
                    <b>{m.people_invite_open()}</b>
                    <small>
                      {ROLE_LABEL[i.role]()} · {m.people_invite_until({ date: day(i.expiresAt) })}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="btn ghost"
                    disabled={busy}
                    onClick={() => void act('DELETE', `invites/${i.id}`)}
                  >
                    {m.people_invite_cancel()}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {problem ? (
            <p className="box-b err" role="alert">
              <Icon name="i-alert" />
              <span>{memberProblem(problem)}</span>
            </p>
          ) : null}
          <Invite base={base} onMade={load} />
        </>
      )}
    </section>
  );
}

function Invite({ base, onMade }: Readonly<{ base: string; onMade: () => Promise<void> }>) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<MemberRole>('reader');
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function make(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `${base}/invites`, { role }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as {
      url?: string;
      error?: { code?: string };
    } | null;
    setBusy(false);
    if (!response?.ok || !body?.url) return setProblem(body?.error?.code ?? 'failed');
    setUrl(body.url);
    await onMade();
  }

  if (url)
    return (
      <div className="box-b stack" role="status">
        <p className="msg">{m.people_link_ready({ role: ROLE_LABEL[role]() })}</p>
        <CopyLine text={url} label={m.people_link()} />
        <p className="st-note">{m.people_link_note()}</p>
        <div className="acts">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setUrl(null);
              setOpen(false);
            }}
          >
            {m.people_link_done()}
          </button>
        </div>
      </div>
    );
  if (!open)
    return (
      <div className="box-b">
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          <Icon name="i-plus" />
          {m.people_invite()}
        </button>
      </div>
    );
  return (
    <form className="box-b stack" onSubmit={(e) => void make(e)}>
      <fieldset className="ppl-c">
        <legend>{m.people_choose()}</legend>
        {ROLES.map((value) => (
          <label key={value}>
            <input
              type="radio"
              name="role"
              value={value}
              autoFocus={value === role}
              checked={role === value}
              onChange={() => setRole(value)}
            />
            <span>
              <b>{ROLE_LABEL[value]()}</b>
              <small>{ROLE_NOTE[value]()}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="st-note">{m.people_never()}</p>
      {problem ? (
        <p className="err" role="alert">
          <Icon name="i-alert" />
          <span>{memberProblem(problem)}</span>
        </p>
      ) : null}
      <div className="acts">
        <button type="submit" className="btn pri" disabled={busy}>
          {busy ? m.people_making() : m.people_make()}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => setOpen(false)}>
          {m.agents_cancel()}
        </button>
      </div>
    </form>
  );
}
