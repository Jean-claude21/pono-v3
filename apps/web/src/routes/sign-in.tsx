import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState } from 'react';
import { BRANDS, Icon } from '@pono/design';
import { getProviders } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { Entry, ErrorLine } from '@/shell/Entry.tsx';

const ERRORS: Record<string, () => string> = {
  state: m.sign_in_error_state,
  provider: m.sign_in_error_provider,
  closed: m.sign_in_error_closed,
};

export const Route = createFileRoute('/sign-in')({
  validateSearch: (search: Record<string, unknown>): { error?: string; next?: string } => ({
    ...(typeof search.error === 'string' ? { error: search.error } : {}),
    ...(typeof search.next === 'string' ? { next: search.next } : {}),
  }),
  beforeLoad: ({ context }) => {
    if (context.viewer) throw redirect({ to: context.viewer.termsAccepted ? '/' : '/welcome' });
  },
  loader: () => getProviders(),
  head: () => ({ meta: [{ title: `${m.sign_in_title()} · ${m.meta_title()}` }] }),
  component: SignIn,
});

function SignIn() {
  const providers = Route.useLoaderData();
  const { error, next } = Route.useSearch();
  // Where to come back after signing in (the assistant's consent screen); the server checks it.
  const back = next ? `next=${encodeURIComponent(next)}` : '';
  const [login, setLogin] = useState('');

  return (
    <Entry>
      <div>
        <h1>{m.sign_in_title()}</h1>
        <p>{m.sign_in_intro()}</p>
      </div>
      <ErrorLine text={error ? (ERRORS[error] ?? ERRORS.state!)() : null} />
      {providers
        .filter((id) => BRANDS[id])
        .map((id) => (
          <a key={id} className="btn pri" href={`/auth/sign-in/${id}${back ? `?${back}` : ''}`}>
            <Icon name={BRANDS[id]!.icon} />
            {m.sign_in_with({ provider: BRANDS[id]!.name })}
          </a>
        ))}
      {providers.includes('dev') ? (
        <form
          className="entry-f"
          onSubmit={(event) => {
            event.preventDefault();
            window.location.href = `/auth/sign-in/dev?login=${encodeURIComponent(login)}${back ? `&${back}` : ''}`;
          }}
        >
          <div className="field">
            <label htmlFor="login">{m.sign_in_dev_label()}</label>
            <input
              id="login"
              className="in-t"
              value={login}
              onChange={(event) => setLogin(event.target.value)}
              placeholder={m.sign_in_dev_login()}
              pattern="[a-zA-Z0-9-]{1,39}"
              autoComplete="username"
              required
            />
          </div>
          <button type="submit" className="btn">
            {m.sign_in_dev_submit()}
          </button>
        </form>
      ) : null}
      {providers.length === 0 ? <p className="entry-alt">{m.sign_in_unavailable()}</p> : null}
    </Entry>
  );
}
