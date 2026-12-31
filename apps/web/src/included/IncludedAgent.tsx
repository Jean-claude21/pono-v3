import { INCLUDED_AGENT } from '@pono/contracts';
import { useEffect, useState } from 'react';
import { BRANDS, Icon } from '@pono/design';
import type { IncludedResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

/** The agent included with Pono, for a limited trial (spec 064). */
export const INCLUDED = INCLUDED_AGENT;

/** What is left of the person's trial; null until read, or when this server includes no agent. */
export function useIncluded(on = true): IncludedResponse | null {
  const [read, setRead] = useState<IncludedResponse | null>(null);
  useEffect(() => {
    if (!on) return;
    let left = false;
    void fetch('/v1/me/included')
      .then((r) => (r.ok ? (r.json() as Promise<IncludedResponse>) : null))
      .then((said) => !left && setRead(said?.available ? said : null))
      .catch(() => undefined);
    return () => {
      left = true;
    };
  }, [on]);
  return read;
}

/** Its card, beside the agents the person links; nothing when this server includes none. */
export function IncludedCard({ on = true }: Readonly<{ on?: boolean }>) {
  const read = useIncluded(on);
  if (!read) return null;
  const brand = BRANDS[INCLUDED]!;
  const percent = read.leftPercent;
  return (
    <section className="box" aria-labelledby="included-agent">
      <header className="box-h">
        <span className="agent-logo" aria-hidden="true">
          <Icon name={brand.icon} />
        </span>
        <h2 id="included-agent">{brand.name}</h2>
        <span className="sp" />
        <span className={percent > 0 ? 'state ok' : 'state idle'}>
          <i aria-hidden="true" />
          {percent > 0 ? m.included_on() : m.included_over()}
        </span>
      </header>
      <div className="box-b agent-b">
        <p className="msg">{percent > 0 ? m.included_note() : m.included_over_note()}</p>
        <dl className="agent-quotas">
          <div>
            <dt>{m.included_trial()}</dt>
            <dd>
              <span className="bar" aria-hidden="true">
                <i className={percent <= 10 ? 'neg' : undefined} style={{ width: `${percent}%` }} />
              </span>
              <span className="pct">{m.included_left({ percent })}</span>
            </dd>
          </div>
        </dl>
        <p className="st-note">{m.included_data()}</p>
      </div>
    </section>
  );
}
