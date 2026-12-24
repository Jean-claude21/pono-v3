import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { postJson } from '@/account/viewer.ts';
import { LEGAL_PATHS } from '@/legal/content.ts';
import * as m from '@/paraglide/messages.js';
import { Entry, ErrorLine } from '@/shell/Entry.tsx';

/** The console only, never another site: the same rule as the API's after signing in. */
const consolePath = (next: unknown): next is string =>
  typeof next === 'string' &&
  (/^\/(?!\/)[\w\-/]*$/.test(next) || /^\/connect\?r=[0-9a-f-]{36}$/.test(next));

export const Route = createFileRoute('/welcome')({
  validateSearch: (search: Record<string, unknown>): { next?: string } =>
    consolePath(search.next) ? { next: search.next } : {},
  beforeLoad: ({ context, search }) => {
    if (!context.viewer) throw redirect({ to: '/sign-in' });
    if (context.viewer.termsAccepted) throw redirect({ href: search.next ?? '/' });
    return { viewer: context.viewer };
  },
  head: () => ({ meta: [{ title: `${m.welcome_title()} · ${m.meta_title()}` }] }),
  component: Welcome,
});

function Welcome() {
  const { viewer } = Route.useRouteContext();
  const { next } = Route.useSearch();
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await postJson('/v1/me/terms', { accepted }).catch(() => null);
    if (response?.ok) {
      window.location.href = next ?? '/';
      return;
    }
    setError(m.error_network());
    setBusy(false);
  }

  return (
    <Entry>
      <div>
        <h1>{m.welcome_title()}</h1>
        <p>{m.welcome_intro()}</p>
        <p className="entry-alt">{m.welcome_signed_as({ login: viewer.login })}</p>
      </div>
      <form className="entry-f" onSubmit={submit}>
        <label className="terms" htmlFor="terms">
          <input
            id="terms"
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            required
          />
          <span>
            {m.terms_before()}{' '}
            <a href={LEGAL_PATHS.terms} target="_blank" rel="noopener">
              {m.terms_link()}
            </a>{' '}
            {m.terms_and()}{' '}
            <a href={LEGAL_PATHS.privacy} target="_blank" rel="noopener">
              {m.privacy_link()}
            </a>
          </span>
        </label>
        <ErrorLine text={error} />
        <button type="submit" className="btn pri" disabled={!accepted || busy}>
          {m.welcome_submit()}
        </button>
      </form>
    </Entry>
  );
}
