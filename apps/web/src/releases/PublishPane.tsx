import { useState } from 'react';
import { Icon } from '@pono/design';
import type { ProjectReleasesResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { ToolLogo } from '@/tools/ToolLogo.tsx';
import { send } from '@/tools/useTools.ts';
import {
  actionText,
  isMoving,
  isRepairable,
  RELEASE_LABEL,
  releaseClass,
  type Release,
} from './labels.ts';
import { Domain } from './Domain.tsx';
import { LiveRelease } from './LiveRelease.tsx';
import { Goals } from './Goals.tsx';
import { Loops } from './Loops.tsx';
import { Measures } from './Measures.tsx';
import { Signals } from './Signals.tsx';
import { dateOf, Failure, hostOf, Progress } from './parts.tsx';
import type { Releases } from './useReleases.ts';
import { Views } from '@/shell/Tabs.tsx';

/** Where the project is online for its person, before everyone else (spec 025). */
export function PublishPane({
  slug,
  name,
  releases,
}: Readonly<{ slug: string; name: string; releases: Releases }>) {
  const { read, live, signals, failed, load } = releases;
  if (!read || !live)
    return (
      <p className="box pg-empty" role="status">
        {failed ? m.error_network() : m.tools_loading()}
      </p>
    );
  if (!read.hosting) return <NoHost slug={slug} />;
  return (
    <>
      <TestRelease slug={slug} read={read} hosting={read.hosting} load={load} />
      <LiveRelease slug={slug} name={name} live={live} releases={releases} />
      {live.domain || live.domains ? <Domain slug={slug} live={live} load={load} /> : null}
      {signals && (signals.live || signals.signals.length) ? (
        <Signals slug={slug} read={signals} load={load} />
      ) : null}
      {signals?.live ? <Measures slug={slug} watching={releases.watching} moved={signals} /> : null}
      {signals?.live ? <Goals slug={slug} watching={releases.watching} moved={signals} /> : null}
      {signals?.live ? <Loops slug={slug} watching={releases.watching} moved={signals} /> : null}
      <Versions slug={slug} test={read.releases} live={live.releases} />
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

function Versions({
  slug,
  test,
  live,
}: Readonly<{ slug: string; test: readonly Release[]; live: readonly Release[] }>) {
  const [shown, setShown] = useState('test');
  const list = shown === 'live' ? live : test;
  return (
    <section className="box" aria-labelledby="versions-h">
      <header className="box-h">
        <h2 id="versions-h">{m.release_versions()}</h2>
      </header>
      {live.length ? (
        <Views
          label={m.release_versions()}
          items={[
            { key: 'test', label: m.release_versions_test() },
            { key: 'live', label: m.release_versions_live() },
          ]}
          current={shown}
          onSelect={setShown}
        />
      ) : null}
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
                  <time dateTime={release.at}>{dateOf(release.at)}</time>
                </b>
                <small>
                  {release.domain
                    ? m.release_brings_address({ address: release.domain })
                    : release.back
                      ? m.release_brings_back()
                      : release.specs.length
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
