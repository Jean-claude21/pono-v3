import { zone } from '@/shell/zone.ts';
import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { MinutesResponse, WaitingResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { SummaryMoment } from '@/account/SummaryMoment.tsx';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Shell } from '@/shell/Shell.tsx';

const API = () => process.env.PONO_API_URL ?? 'http://127.0.0.1:8787';

/** The person's minutes this month (spec 013): never an amount. */
const loadMinutes = createServerFn({ method: 'GET' }).handler(async () => {
  const response = await fetch(`${API()}/v1/me/minutes`, {
    headers: { cookie: getRequestHeader('cookie') ?? '' },
  });
  return response.ok ? ((await response.json()) as MinutesResponse) : null;
});

/** What waits for the person's word across her projects (spec 027). */
const loadWaiting = createServerFn({ method: 'GET' }).handler(async () => {
  const response = await fetch(`${API()}/v1/me/waiting`, {
    headers: { cookie: getRequestHeader('cookie') ?? '' },
  });
  return response.ok ? ((await response.json()) as WaitingResponse) : null;
});

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: async () => {
    const [minutes, waiting] = await Promise.all([loadMinutes(), loadWaiting()]);
    return { minutes, waiting };
  },
  component: Home,
});

type Item = WaitingResponse['items'][number];

const KIND: Record<Item['kind'], { label: () => string; tone: string }> = {
  validate: { label: m.inbox_kind_validate, tone: 'state' },
  review: { label: m.inbox_kind_review, tone: 'state' },
  stuck: { label: m.inbox_kind_stuck, tone: 'state bad' },
  limit: { label: m.inbox_kind_limit, tone: 'state' },
  secret: { label: m.inbox_kind_secret, tone: 'state' },
};

function Home() {
  const { viewer } = Route.useRouteContext();
  const { minutes, waiting } = Route.useLoaderData();
  const date = new Intl.DateTimeFormat(getLocale(), {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: zone(),
  });
  const items = waiting?.items ?? [];
  return (
    <Shell title={m.nav_home()} current="/" viewer={viewer}>
      <div className="thread">
        <div className="col">
          <section className="inbox" aria-labelledby="inbox-title">
            <p className="msg" id="inbox-title">
              <b>{m.inbox_title()}</b> · <span className="num">{items.length}</span>
            </p>
            {items.length ? (
              <ul className="projects inbox-list">
                {items.map((item) => (
                  <li key={`${item.kind}-${item.path}-${item.subject}`}>
                    <a href={item.path}>
                      <span className="projects-name">{item.project.name}</span>
                      <span className={KIND[item.kind].tone}>
                        <i aria-hidden="true" />
                        {KIND[item.kind].label()}
                      </span>
                      <span className="inbox-what">
                        {item.subject}
                        {item.verdict
                          ? ` · ${m.inbox_verdict({
                              pass: String(item.verdict.pass),
                              total: String(item.verdict.total),
                            })}`
                          : null}
                        {item.held
                          ? ` · ${item.held === 'budget' ? m.inbox_held_budget() : m.inbox_held_no_window()}`
                          : null}
                      </span>
                      <span className="inbox-since">
                        {item.resumesAt
                          ? m.inbox_resumes({ date: date.format(new Date(item.resumesAt)) })
                          : m.inbox_since({ date: date.format(new Date(item.since)) })}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="box inbox-empty">{m.inbox_empty()}</p>
            )}
            {waiting?.mail.available ? <MailSwitch initial={waiting.mail.enabled} /> : null}
            {waiting?.mail.available ? (
              <SummaryMoment initial={waiting.summary} format={date} />
            ) : null}
          </section>
          <p className="msg">{m.home_tagline()}</p>
          {minutes && minutes.works > 0 ? (
            <p className="done">
              {m.home_minutes({ minutes: String(minutes.minutes), works: String(minutes.works) })}
            </p>
          ) : null}
          <p className="done">{m.home_status()}</p>
        </div>
      </div>
    </Shell>
  );
}

/** The person's choice about « À décider » e-mails, kept on her account (spec 027). */
function MailSwitch({ initial }: { initial: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const change = async (next: boolean) => {
    setSaving(true);
    setFailed(false);
    setEnabled(next);
    const response = await sendJson('PUT', '/v1/me/waiting/mail', { enabled: next }).catch(
      () => null,
    );
    if (!response?.ok) {
      setEnabled(!next);
      setFailed(true);
    }
    setSaving(false);
  };
  return (
    <div className="inbox-mail">
      <label className="terms" htmlFor="inbox-mail">
        <input
          id="inbox-mail"
          type="checkbox"
          checked={enabled}
          disabled={saving}
          onChange={(event) => void change(event.target.checked)}
          aria-describedby="inbox-mail-hint"
        />
        <span>{m.inbox_mail()}</span>
      </label>
      <p className="inbox-hint" id="inbox-mail-hint">
        {m.inbox_mail_hint()}
      </p>
      {failed ? (
        <p className="err" role="alert">
          {m.inbox_mail_error()}
        </p>
      ) : null}
    </div>
  );
}
