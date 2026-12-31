import * as m from '@/paraglide/messages.js';
import { Entry } from './Entry.tsx';

/** Pono could not answer (a restart, a cut): said in the person's words, never the raw error (076). */
export function Broken() {
  return (
    <Entry>
      <div role="alert">
        <h1>{m.broken_title()}</h1>
        <p>{m.broken_text()}</p>
      </div>
      <button className="btn" type="button" onClick={() => window.location.reload()}>
        {m.broken_again()}
      </button>
    </Entry>
  );
}
