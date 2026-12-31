import type { SignalsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { longDay } from '@/board/labels.ts';

/** What the last reading of the packages says, in one sentence (spec 075). */
export function packagesNote(read: SignalsResponse): string {
  const { packages, live } = read;
  if (!live) return m.packages_offline();
  if (!packages) return m.packages_soon();
  if (!packages.followed) return m.packages_absent();
  return m.packages_read({ total: packages.total, date: longDay(packages.lookedAt) });
}

/** The phase that never ends: flaws, faults and old packages, whatever the plan says. */
export function Upkeep({ slug, read }: Readonly<{ slug: string; read: SignalsResponse | null }>) {
  if (!read) return null;
  const open = read.signals.filter((s) => s.state === 'open' || s.state === 'fixing');
  const count = (kinds: readonly string[]) => open.filter((s) => kinds.includes(s.kind)).length;
  const flaws = count(['package']);
  const faults = count(['error', 'down', 'checks']);
  const old = count(['old']);
  const followed = read.live && read.packages?.followed;
  const rows = [
    {
      name: m.upkeep_flaws(),
      note: packagesNote(read),
      state: flaws ? 'state bad' : followed ? 'state ok' : 'state idle',
      says: flaws
        ? m.upkeep_open({ count: flaws })
        : followed
          ? m.upkeep_none()
          : m.upkeep_unknown(),
    },
    {
      name: m.upkeep_faults(),
      note: m.upkeep_faults_note(),
      state: faults ? 'state bad' : read.live ? 'state ok' : 'state idle',
      says: faults
        ? m.upkeep_open({ count: faults })
        : read.live
          ? m.upkeep_none()
          : m.upkeep_unknown(),
    },
    {
      name: m.upkeep_old(),
      note: m.upkeep_old_note(),
      state: old ? 'state wait' : 'state idle',
      says: old ? m.upkeep_lot() : m.upkeep_later(),
    },
  ];
  return (
    <article className="rm-phase" aria-labelledby="upkeep-h">
      <div className="rm-phase-h">
        <h3 id="upkeep-h">{m.upkeep_title()}</h3>
        <span className="state run">
          <i aria-hidden="true" />
          {m.upkeep_always()}
        </span>
        <div className="rm-exit">
          <h4>{m.upkeep_aim()}</h4>
          <p>{m.upkeep_aim_what()}</p>
        </div>
        <a className="lnk" href={`/projects/${slug}?tab=app#signals`}>
          {m.upkeep_see()}
        </a>
      </div>
      <ul className="rm-list rm-up">
        {rows.map((row) => (
          <li key={row.name}>
            <span className="rm-name">
              {row.name}
              <span className="rm-dates">{row.note}</span>
            </span>
            <span className={row.state}>
              <i aria-hidden="true" />
              {row.says}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}
