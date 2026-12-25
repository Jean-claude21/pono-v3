import { useEffect, useRef } from 'react';
import type { WakeUpsResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { moment } from '@/board/labels.ts';
import type { Act } from './WakeUps.tsx';

type Arrival = WakeUpsResponse['arrivals'][number];

function nameOf(arrival: Arrival): string {
  if (arrival.source === 'bell') return arrival.bell ?? m.arrivals_bell_gone();
  const number = /(\d+)(?:#.*)?$/.exec(arrival.url ?? '')?.[1] ?? '';
  return arrival.source === 'issue'
    ? m.arrivals_issue({ number })
    : m.arrivals_remark({ number: arrival.title.replace('#', '') });
}

function stateOf(arrival: Arrival): { tone: string; text: string } {
  const { outcome, spec } = arrival;
  if (outcome === 'told')
    return arrival.waits
      ? { tone: 'state wait', text: m.arrivals_state_told() }
      : { tone: 'state idle', text: m.arrivals_state_seen() };
  if (outcome === 'waiting') return { tone: 'state', text: m.arrivals_state_waiting() };
  if (outcome === 'noted') return { tone: 'state idle', text: m.arrivals_state_noted() };
  if (!spec) return { tone: 'state idle', text: m.arrivals_state_gone() };
  return {
    tone: 'state ok',
    text:
      outcome === 'card'
        ? m.arrivals_state_card({ number: spec.number })
        : m.arrivals_state_agent(),
  };
}

/** What Pono did of it, and why. */
function whyOf({ outcome, reason, source, spec }: Arrival): string | null {
  if (outcome === 'card') return spec ? m.arrivals_why_card({ number: spec.number }) : null;
  if (outcome === 'agent') return spec ? m.arrivals_why_agent({ number: spec.number }) : null;
  if (reason === 'full') return m.arrivals_why_full();
  if (reason === 'level') return m.arrivals_why_level();
  if (reason === 'no_agent') return m.arrivals_why_no_agent();
  if (reason === 'stranger')
    return source === 'issue' ? m.arrivals_why_stranger_issue() : m.arrivals_why_stranger_remark();
  if (reason === 'over')
    return source === 'remark' ? m.arrivals_why_over_remark() : m.arrivals_why_over_issue();
  return outcome === 'told' ? m.arrivals_why_chosen_told() : m.arrivals_why_chosen_note();
}

/** What came lately from outside, with what Pono did of each (spec 049). */
export function Arrivals({
  slug,
  arrivals,
  busy,
  act,
}: Readonly<{ slug: string; arrivals: Arrival[]; busy: boolean; act: Act }>) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.location.hash === '#arrivals') box.current?.scrollIntoView();
  }, []);
  return (
    <section id="arrivals" ref={box} className="box" aria-labelledby="arrivals-h">
      <header className="box-h">
        <h2 id="arrivals-h">{m.arrivals_title()}</h2>
      </header>
      {arrivals.length ? (
        <ul className="ll">
          {arrivals.map((arrival) => (
            <Row key={arrival.id} slug={slug} arrival={arrival} busy={busy} act={act} />
          ))}
        </ul>
      ) : (
        <div className="box-b">
          <p className="msg">{m.arrivals_empty()}</p>
        </div>
      )}
    </section>
  );
}

function Row({
  slug,
  arrival,
  busy,
  act,
}: Readonly<{ slug: string; arrival: Arrival; busy: boolean; act: Act }>) {
  const { id, spec, outcome, source, url, author, count, detail } = arrival;
  const about = `arrival-${id}`;
  const state = stateOf(arrival);
  const why = whyOf(arrival);
  const title = source === 'remark' ? null : arrival.title || m.arrivals_untitled();
  const makes = source !== 'remark' && (outcome === 'noted' || outcome === 'told');
  const button = (label: string, path: string, className: string) => (
    <button
      type="button"
      className={className}
      disabled={busy}
      aria-describedby={about}
      onClick={() => void act('POST', `/arrivals/${id}/${path}`)}
    >
      {label}
    </button>
  );
  return (
    <li className="ll-d">
      <details open={arrival.waits}>
        <summary>
          <b id={about}>
            {title ?? nameOf(arrival)}
            <small>
              {[
                title ? nameOf(arrival) : null,
                author ? m.arrivals_by({ login: author }) : null,
                count > 1
                  ? m.arrivals_times({ count: String(count), date: moment(arrival.lastAt) })
                  : moment(arrival.lastAt),
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </b>
          <span className={state.tone}>
            <i aria-hidden="true" />
            {state.text}
          </span>
        </summary>
        {why ? <p>{why}</p> : null}
        {detail ? (
          <div className="wk-a">
            <span>{m.arrivals_said()}</span>
            <pre tabIndex={0} aria-label={m.arrivals_said()}>
              {detail}
            </pre>
          </div>
        ) : null}
        <div className="acts">
          {makes ? button(m.arrivals_make(), 'card', arrival.waits ? 'btn pri' : 'btn') : null}
          {arrival.waits ? button(m.arrivals_seen(), 'seen', 'btn') : null}
          {spec ? (
            <a className="btn" href={`/projects/${slug}/specs/${spec.id}`} aria-describedby={about}>
              {m.arrivals_see_spec({ number: spec.number })}
            </a>
          ) : null}
          {url ? (
            <a
              className="btn ghost"
              href={url}
              target="_blank"
              rel="noreferrer"
              aria-describedby={about}
            >
              {m.arrivals_open()}
            </a>
          ) : null}
        </div>
      </details>
    </li>
  );
}
