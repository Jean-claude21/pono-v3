import { createFileRoute } from '@tanstack/react-router';
import * as m from '@/paraglide/messages.js';
import { Shell } from '@/shell/Shell.tsx';

export const Route = createFileRoute('/')({ component: Home });

function Home() {
  return (
    <Shell title={m.nav_home()}>
      <div className="thread">
        <div className="col">
          <p className="msg">{m.home_tagline()}</p>
          <p className="done">{m.home_status()}</p>
        </div>
      </div>
    </Shell>
  );
}
