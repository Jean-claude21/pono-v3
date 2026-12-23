import { Icon } from '@pono/design';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { failureText, NOTHING_ONLINE, type Release } from './labels.ts';

export const hostOf = (address: string) => new URL(address).host;
export const dateOf = (at: string) =>
  new Date(at).toLocaleString(getLocale(), {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });

export function Progress({
  release,
  host,
  live,
}: Readonly<{ release: Release; host: string; live?: boolean }>) {
  const steps = [
    {
      key: 'starting',
      label: m.release_step_starting(),
      note: live ? m.release_step_live_note() : m.release_step_starting_note(),
    },
    {
      key: 'building',
      label: m.release_step_building(),
      note: m.release_step_building_note({ host }),
    },
    { key: 'checking', label: m.release_step_checking(), note: m.release_step_checking_note() },
  ];
  const at = steps.findIndex((s) => s.key === release.state);
  const time = new Date(release.at).toLocaleTimeString(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <div className="rel-go">
      <ol className="steps-x" aria-label={m.release_steps()}>
        {steps.map((step, i) => (
          <li
            key={step.key}
            className={i === at ? 'now' : i < at ? undefined : 'todo'}
            aria-current={i === at ? 'step' : undefined}
          >
            <Icon name={i < at ? 'i-check' : i === at ? 'i-clock' : 'i-minus'} />
            <span>
              <b>{step.label}</b>
              <small>{step.note}</small>
            </span>
          </li>
        ))}
      </ol>
      <p className="st-note">{m.release_since({ time })}</p>
    </div>
  );
}

export function Failure({
  slug,
  release,
  served,
}: Readonly<{ slug: string; release: Release; served: boolean }>) {
  // Built then broken, the new version is the one the address shows.
  const before =
    served && release.failure !== 'release_no_answer' && !NOTHING_ONLINE.has(release.failure ?? '');
  return (
    <>
      <p className="err">
        <Icon name="i-alert" />
        <span>
          {failureText(release.failure)} {before ? m.release_still_served() : null}
        </span>
      </p>
      {release.detail ? (
        <details className="rel-said">
          <summary>{m.release_host_said()}</summary>
          <pre tabIndex={0}>{release.detail}</pre>
        </details>
      ) : null}
      {release.fixSpec ? (
        <p className="otl-w">
          {m.release_fixing()}{' '}
          <a className="lnk" href={`/projects/${slug}/specs/${release.fixSpec}`}>
            {m.release_see_spec()}
          </a>
        </p>
      ) : null}
    </>
  );
}
