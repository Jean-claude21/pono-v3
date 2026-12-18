import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeader } from '@tanstack/react-start/server';
import type { MinutesResponse } from '@pono/contracts';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';

/** The person's minutes this month (spec 013): never an amount. */
const loadMinutes = createServerFn({ method: 'GET' }).handler(async () => {
  const response = await fetch(
    `${process.env.PONO_API_URL ?? 'http://127.0.0.1:8787'}/v1/me/minutes`,
    { headers: { cookie: getRequestHeader('cookie') ?? '' } },
  );
  return response.ok ? ((await response.json()) as MinutesResponse) : null;
});

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  loader: () => loadMinutes(),
  component: Home,
});

function Home() {
  const { viewer } = Route.useRouteContext();
  const minutes = Route.useLoaderData();
  return (
    <Shell title={m.nav_home()} current="/" viewer={viewer}>
      <div className="thread">
        <div className="col">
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
