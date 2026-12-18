import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import { requireMember } from '@/account/guards.ts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { Entry, ErrorLine } from '@/shell/Entry.tsx';

/** The assistant's request waiting for consent; `null` when it expired or was answered. */
const loadRequest = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const response = await fetch(
      `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/oauth/requests/${encodeURIComponent(id)}`,
      { headers: { cookie: getRequestHeader('cookie') ?? '' } },
    );
    if (!response.ok) return null;
    return (await response.json()) as { clientName: string; redirectHost: string };
  });

export const Route = createFileRoute('/connect')({
  validateSearch: (search: Record<string, unknown>): { r?: string } =>
    typeof search.r === 'string' ? { r: search.r } : {},
  beforeLoad: ({ context, search }) => ({
    viewer: requireMember(context.viewer, search.r ? `/connect?r=${search.r}` : undefined),
  }),
  loaderDeps: ({ search }) => ({ r: search.r ?? '' }),
  loader: ({ deps }) => loadRequest({ data: deps.r }),
  head: () => ({ meta: [{ title: `${m.connect_title()} · ${m.meta_title()}` }] }),
  component: Connect,
});

/** The consent screen: the person lets her assistant act for her, or refuses. */
function Connect() {
  const request = Route.useLoaderData();
  const { r } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function answer(approve: boolean) {
    setBusy(true);
    setProblem(null);
    const response = await sendJson('POST', `/v1/oauth/requests/${r}`, { approve }).catch(
      () => null,
    );
    const body = (await response?.json().catch(() => null)) as { redirect?: string } | null;
    if (!response?.ok || !body?.redirect) {
      setBusy(false);
      return setProblem(response ? m.connect_expired() : m.error_network());
    }
    window.location.href = body.redirect;
  }

  return (
    <Entry>
      <div>
        <h1>{m.connect_title()}</h1>
        {request ? (
          <>
            <p>{m.connect_intro({ client: request.clientName })}</p>
            <p>{m.connect_word()}</p>
          </>
        ) : (
          <p>{m.connect_expired()}</p>
        )}
      </div>
      <ErrorLine text={problem} />
      {request ? (
        <>
          <button type="button" className="btn pri" disabled={busy} onClick={() => answer(true)}>
            {m.connect_allow()}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => answer(false)}>
            {m.connect_deny()}
          </button>
          <p className="entry-alt">{m.connect_back({ host: request.redirectHost })}</p>
        </>
      ) : null}
    </Entry>
  );
}
