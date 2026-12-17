import { createFileRoute } from '@tanstack/react-router';
import * as m from '@/paraglide/messages.js';

export const Route = createFileRoute('/')({ component: Home });

function Home() {
  return (
    <main className="home">
      <h1>{m.home_title()}</h1>
      <p className="tagline">{m.home_tagline()}</p>
      <p className="status">{m.home_status()}</p>
    </main>
  );
}
