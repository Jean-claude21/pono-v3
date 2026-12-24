import type { AdminHelpResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { dateTime } from '@/works/labels.ts';

/** Who asked for help and is still open to it: the unanswered first, the oldest first. */
export function HelpList({ requests }: Readonly<AdminHelpResponse>) {
  if (!requests.length) return <p className="box pg-empty">{m.admin_help_none()}</p>;
  return (
    <ul className="projects is-shared">
      {requests.map((r) => (
        <li key={r.project}>
          <a href={`/shared/${r.project}`}>
            <span className="projects-name">
              {r.name} · {r.owner}
            </span>
            <span className={r.answered ? 'state ok' : 'state wait'}>
              <i aria-hidden="true" />
              {r.answered ? m.admin_help_answered() : m.admin_help_waits()}
            </span>
            <span className="projects-idea">{r.reason}</span>
            <span className="projects-idea">
              {m.admin_help_when({ from: dateTime(r.askedAt), to: dateTime(r.expiresAt) })}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
