import { createFileRoute } from '@tanstack/react-router';
import { requireMember } from '@/account/guards.ts';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => ({ viewer: requireMember(context.viewer) }),
  component: Home,
});

function Home() {
  const { viewer } = Route.useRouteContext();
  return (
    <Shell title={m.nav_home()} current="/" viewer={viewer}>
      <div className="thread">
        <div className="col">
          <p className="msg">{m.home_tagline()}</p>
          <p className="done">{m.home_status()}</p>
        </div>
      </div>
    </Shell>
  );
}
