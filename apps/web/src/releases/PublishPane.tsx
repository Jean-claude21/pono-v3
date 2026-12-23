import { useState } from 'react';
import { Icon } from '@pono/design';
import type { ProjectReleasesResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { ToolLogo } from '@/tools/ToolLogo.tsx';
import { send } from '@/tools/useTools.ts';
import {
  actionText,
  failureText,
  isMoving,
  isRepairable,
  RELEASE_LABEL,
  releaseClass,
  type Release,
} from './labels.ts';
import type { Releases } from './useReleases.ts';

const hostOf = (address: string) => new URL(address).host;

/** Where the project is online for its person, before everyone else (spec 025). */
export function PublishPane({ slug, releases }: Readonly<{ slug: string; releases: Releases }>) {
  const { read, failed, load } = releases;
  if (!read)
    return (
      <p className="box pg-empty" role="status">
        {failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  if (!read.hosting) return <NoHost slug={slug} />;
  return (
    <>
      <TestRelease slug={slug} read={read} hosting={read.hosting} load={load} />
      <Versions slug={slug} list={read.releases} />
    </>
  );
}

function NoHost({ slug }: Readonly<{ slug: string }>) {
  return (
    <section className="box" aria-labelledby="where-h">
      <header className="box-h">
        <h2 id="where-h">{m.release_where()}</h2>
      </header>
      <div className="box-b stack">
        <p className="msg">{m.release_where_none()}</p>
        <div className="acts">
          <a className="btn pri" href={`/projects/${slug}?tab=tools&view=tools`}>
            {m.release_where_choose()}
          </a>
        </div>
      </div>
    </section>
  );
}

function TestRelease({
  slug,
  read,
  hosting,
  load,
}: Readonly<{
  slug: string;
  read: ProjectReleasesResponse;
  hosting: NonNullable<ProjectReleasesResponse['hosting']>;
  load: () => Promise<void>;
}>) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const base = `/v1/projects/${slug}/releases`;
  const last = read.releases[0];
  const live = read.releases.find((r) => r.state === 'live');
  const pictured = read.releases.find((r) => r.state === 'live' && r.image);
  const moving = isMoving(last?.state);
  const lacking = !last && read.missing.length > 0;

  async function act(name: string, method: 'POST' | 'DELETE', path = '') {
    setBusy(name);
    setProblem(null);
    const code = await send(method, `${base}${path}`, { locale: getLocale() });
    await load();
    setBusy(null);
    setProblem(code);
    if (!code) setRemoving(false);
  }

  const count = read.accepted - read.pending.length;
  return (
    <section className="box" aria-labelledby="test-h">
      <header className="box-h">
        <h2 id="test-h">{m.release_test()}</h2>
        <span className="sp" />
        <span className={last ? releaseClass(last.state) : 'state idle'} role="status">
          {moving ? <span className="live" aria-hidden="true" /> : <i aria-hidden="true" />}
          {last ? RELEASE_LABEL[last.state]() : m.release_none()}
        </span>
      </header>
      {moving && last ? <Progress release={last} host={hosting.name} /> : null}
      <div className="box-b rel">
        <a
          className={pictured ? 'shot' : 'shot no'}
          {...(read.address ? { href: read.address, target: '_blank', rel: 'noreferrer' } : {})}
        >
          {pictured ? (
            <img src={`${base}/${pictured.id}/image`} alt={m.release_image_alt()} />
          ) : (
            m.release_image_none()
          )}
        </a>
        <div className="stack">
          <p className="msg">{m.release_test_note()}</p>
          <dl className="sheet">
            <div>
              <dt>{m.release_address()}</dt>
              <dd>
                {read.address ? (
                  <a href={read.address} target="_blank" rel="noreferrer">
                    {hostOf(read.address)}
                  </a>
                ) : (
                  m.release_address_none()
                )}
              </dd>
            </div>
            <div>
              <dt>{m.release_content()}</dt>
              <dd>
                {contentText(live ? count : read.accepted)}
                {live ? ` · ${pendingText(read.pending.length)}` : ''}
              </dd>
            </div>
            <div>
              <dt>{m.release_host()}</dt>
              <dd className="rel-host">
                <ToolLogo kind={hosting.kind} />
                {[hosting.label, hosting.place].filter(Boolean).join(' · ')}
              </dd>
            </div>
            {read.exists ? (
              <div>
                <dt>{m.release_seen_by()}</dt>
                <dd>{m.release_seen_by_note()}</dd>
              </div>
            ) : null}
          </dl>
          {last?.state === 'failed' ? (
            <Failure slug={slug} release={last} served={Boolean(read.address)} />
          ) : null}
          {read.prepareSpec && !last ? (
            <p className="otl-w">
              {m.release_preparing()}{' '}
              <a className="lnk" href={`/projects/${slug}/specs/${read.prepareSpec}`}>
                {m.release_see_spec()}
              </a>
            </p>
          ) : lacking ? (
            <p className="otl-w">
              {m.release_missing({ host: hosting.name, files: read.missing.join(', ') })}
            </p>
          ) : null}
          {problem ? (
            <p className="err" role="alert">
              <Icon name="i-alert" />
              <span>{actionText(problem)}</span>
            </p>
          ) : null}
          {removing ? (
            <>
              <p className="otl-w">{m.release_remove_note({ host: hosting.name })}</p>
              <div className="acts">
                <button
                  type="button"
                  className="btn danger"
                  disabled={busy !== null}
                  onClick={() => void act('remove', 'DELETE')}
                >
                  {busy === 'remove' ? m.release_removing() : m.release_remove_confirm()}
                </button>
                <button type="button" className="btn ghost" onClick={() => setRemoving(false)}>
                  {m.agents_cancel()}
                </button>
              </div>
            </>
          ) : (
            <div className="acts">
              {lacking ? (
                read.prepareSpec ? null : (
                  <button
                    type="button"
                    className="btn pri"
                    disabled={busy !== null}
                    onClick={() => void act('prepare', 'POST', '/prepare')}
                  >
                    {m.release_prepare()}
                  </button>
                )
              ) : (
                <>
                  {last?.state === 'failed' && isRepairable(last.failure) && !last.fixSpec ? (
                    <button
                      type="button"
                      className="btn pri"
                      disabled={busy !== null}
                      onClick={() => void act('fix', 'POST', '/fix')}
                    >
                      {m.release_fix()}
                    </button>
                  ) : null}
                  {moving ? null : (
                    <button
                      type="button"
                      className={!last || (live && read.pending.length) ? 'btn pri' : 'btn'}
                      disabled={busy !== null}
                      onClick={() => void act('publish', 'POST')}
                    >
                      {busy === 'publish'
                        ? m.release_starting()
                        : last?.state === 'failed'
                          ? m.release_retry()
                          : last
                            ? m.release_again()
                            : m.release_publish()}
                    </button>
                  )}
                </>
              )}
              {read.exists && !moving ? (
                <button type="button" className="btn ghost" onClick={() => setRemoving(true)}>
                  {m.release_remove()}
                </button>
              ) : null}
            </div>
          )}
          {lacking ? null : <p className="st-note">{m.release_follow_note()}</p>}
        </div>
      </div>
    </section>
  );
}

const contentText = (count: number) =>
  count === 0
    ? m.release_content_start()
    : count === 1
      ? m.release_content_one()
      : m.release_content_many({ count: String(count) });

const pendingText = (count: number) =>
  count === 0
    ? m.release_up_to_date()
    : count === 1
      ? m.release_pending_one()
      : m.release_pending_many({ count: String(count) });

function Progress({ release, host }: Readonly<{ release: Release; host: string }>) {
  const steps = [
    { key: 'starting', label: m.release_step_starting(), note: m.release_step_starting_note() },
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

function Failure({
  slug,
  release,
  served,
}: Readonly<{ slug: string; release: Release; served: boolean }>) {
  // Built then broken, the new version is the one the address shows.
  const before = served && release.failure !== 'release_no_answer';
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

function Versions({ slug, list }: Readonly<{ slug: string; list: readonly Release[] }>) {
  const date = new Intl.DateTimeFormat(getLocale(), {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <section className="box" aria-labelledby="versions-h">
      <header className="box-h">
        <h2 id="versions-h">{m.release_versions()}</h2>
      </header>
      {list.length ? (
        <ul className="rel-l">
          {list.map((release, i) => (
            <li key={release.id}>
              {release.image ? (
                <img
                  src={`/v1/projects/${slug}/releases/${release.id}/image`}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <span className="rel-no" aria-hidden="true">
                  <Icon name="i-minus" />
                </span>
              )}
              <span className="otl-t">
                <b>
                  <time dateTime={release.at}>{date.format(new Date(release.at))}</time>
                </b>
                <small>
                  {release.specs.length
                    ? release.specs.map((s) => `${s.number} ${s.title}`).join(', ')
                    : i === list.length - 1
                      ? m.release_content_start()
                      : m.release_brings_nothing()}
                </small>
              </span>
              {release.commit ? <code>{release.commit.slice(0, 7)}</code> : null}
              <span className={releaseClass(release.state)}>
                <i aria-hidden="true" />
                {RELEASE_LABEL[release.state]()}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="box-b">
          <p className="st-note">{m.release_versions_none()}</p>
        </div>
      )}
    </section>
  );
}
