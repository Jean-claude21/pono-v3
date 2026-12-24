import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { InviteResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import { memberProblem, YOUR_ROLE } from '@/members/labels.ts';
import * as m from '@/paraglide/messages.js';
import { Entry, ErrorLine } from '@/shell/Entry.tsx';

/** What the link invites to; `null` when it was used, cancelled or is too old. */
const loadInvite = createServerFn({ method: 'GET' })
  .validator((token: string) => token)
  .handler(async ({ data: token }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/invites/${encodeURIComponent(token)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`invite: ${response.status}`);
    return (await response.json()) as InviteResponse;
  });

export const Route = createFileRoute('/invite/$token')({
  beforeLoad: ({ context, params }) => ({
    viewer: requireMember(context.viewer, `/invite/${params.token}`),
  }),
  loader: ({ params }) => loadInvite({ data: params.token }),
  head: () => ({
    meta: [
      { title: `${m.invite_title()} · ${m.meta_title()}` },
      // The address is the key: it never goes to another site.
      { name: 'referrer', content: 'no-referrer' },
    ],
  }),
  component: Invite,
});

function Invite() {
  const { viewer } = Route.useRouteContext();
  const invite = Route.useLoaderData();
  const { token } = Route.useParams();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/invites/${token}/accept`).catch(() => null);
    const body = (await response?.json().catch(() => null)) as {
      project?: string;
      error?: { code?: string };
    } | null;
    if (response?.ok && body?.project) {
      window.location.replace(`/shared/${body.project}`);
      return;
    }
    setBusy(false);
    setProblem(
      body?.error?.code === 'not_found'
        ? m.invite_gone()
        : memberProblem(body?.error?.code ?? 'failed'),
    );
  }

  if (!invite || invite.own)
    return (
      <Entry>
        <div>
          <h1>{m.invite_title()}</h1>
          <p>{invite ? m.invite_own() : m.invite_gone()}</p>
        </div>
        <a className="btn" href="/projects">
          {m.nav_projects()}
        </a>
      </Entry>
    );
  return (
    <Entry>
      <div className="inv">
        <h1>{invite.project}</h1>
        <p>{m.invite_intro({ owner: invite.owner })}</p>
        <p>{YOUR_ROLE[invite.role]()}</p>
        <p>{m.invite_owner_sees({ owner: invite.owner, login: viewer.login })}</p>
      </div>
      <ErrorLine text={problem} />
      <button type="button" className="btn pri" disabled={busy} onClick={() => void accept()}>
        {busy ? m.invite_joining() : m.invite_accept()}
      </button>
      <a className="btn ghost" href="/">
        {m.invite_later()}
      </a>
    </Entry>
  );
}
