import { zone } from '@/shell/zone.ts';
import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';

export interface AssistantsList {
  assistants: { id: string; name: string; connectedAt: string; lastUsedAt: string | null }[];
  url: string;
}

/** The connector's address to add in an assistant, and the assistants already connected. */
export function AssistantsCard({ list }: { list: AssistantsList }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const date = new Intl.DateTimeFormat(getLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone(),
  });

  async function disconnect(id: string) {
    await sendJson('POST', `/v1/assistants/${id}/revoke`).catch(() => null);
    setConfirming(null);
    await router.invalidate();
  }

  return (
    <section className="box" aria-labelledby="assistants">
      <header className="box-h">
        <h2 id="assistants">{m.assistants_title()}</h2>
      </header>
      <div className="box-b works-b">
        <p className="msg">{m.assistants_intro()}</p>
        <div className="field">
          <label htmlFor="connector-url">{m.assistants_url()}</label>
          <div className="copy-row">
            <input id="connector-url" className="in-t mono" value={list.url} readOnly />
            <button
              type="button"
              className="btn"
              onClick={() => {
                void navigator.clipboard?.writeText(list.url);
                setCopied(true);
              }}
            >
              {copied ? m.assistants_copied() : m.assistants_copy()}
            </button>
          </div>
        </div>
        {list.assistants.length === 0 ? (
          <p className="st-note">{m.assistants_empty()}</p>
        ) : (
          <ul className="projects works">
            {list.assistants.map((a) => (
              <li key={a.id}>
                <div className="assistant-row">
                  <span className="projects-name">{a.name}</span>
                  {confirming === a.id ? (
                    <button type="button" className="btn danger" onClick={() => disconnect(a.id)}>
                      {m.assistants_disconnect_confirm()}
                    </button>
                  ) : (
                    <button type="button" className="btn ghost" onClick={() => setConfirming(a.id)}>
                      {m.assistants_disconnect()}
                    </button>
                  )}
                  <span className="projects-idea">
                    {m.assistants_since({ date: date.format(new Date(a.connectedAt)) })}
                    {a.lastUsedAt
                      ? ` · ${m.assistants_last({ date: date.format(new Date(a.lastUsedAt)) })}`
                      : ''}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
