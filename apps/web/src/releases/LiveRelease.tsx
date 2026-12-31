import { useState } from 'react';
import { Icon } from '@pono/design';
import type { LiveReleasesResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { Fold } from '@/shell/Fold.tsx';
import { ToolLogo } from '@/tools/ToolLogo.tsx';
import { send } from '@/tools/useTools.ts';
import {
  actionText,
  CHECK_LABEL,
  checkWhy,
  isMoving,
  isRepairable,
  RELEASE_LABEL,
  releaseClass,
} from './labels.ts';
import { dateOf, Failure, hostOf, Progress } from './parts.tsx';
import type { Releases } from './useReleases.ts';

type Asked = 'go' | 'back' | 'data' | 'remove';

/** What everyone sees, the checks before it changes, and the way back (spec 026). */
export function LiveRelease({
  slug,
  name,
  live,
  releases,
}: Readonly<{ slug: string; name: string; live: LiveReleasesResponse; releases: Releases }>) {
  const { checks, load } = releases;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [accepted, setAccepted] = useState<string[]>([]);
  const [written, setWritten] = useState('');
  const base = `/v1/projects/${slug}/releases`;
  const hosting = live.hosting!;
  const last = live.releases[0];
  const moving = isMoving(last?.state);
  const pictured = live.releases.find((r) => r.state === 'live' && r.image);
  const list = checks && checks !== 'unread' ? checks.checks : [];
  const ready =
    list.length > 0 &&
    list.every((c) => c.state === 'ok' || (c.state === 'warns' && accepted.includes(c.id)));
  const keys = checks && checks !== 'unread' ? checks.keys : [];
  // A change pushed without a spec counts too, and a key: the site receives it at a release only.
  const waiting =
    live.pending.length > 0 ||
    keys.length > 0 ||
    Boolean(checks && checks !== 'unread' && checks.changes);
  // Nothing new: going live again would change nothing, unless the last one failed.
  const news = !live.address || waiting || last?.state === 'failed' || last?.back;
  const test = releases.read?.releases.some((r) => r.state === 'live') ?? false;

  async function act(method: 'POST' | 'DELETE', path: string, body: object = {}) {
    setBusy(true);
    setProblem(null);
    const code = await send(method, `${base}/live${path}`, { locale: getLocale(), ...body });
    await load();
    setBusy(false);
    setProblem(code);
    setAsked(null);
    setWritten('');
    if (!code) setAccepted([]);
  }

  const confirm = {
    go: {
      text: (
        <>
          {m.release_go_live_ask()} {m.release_go_live_data()}
          <a className="lnk" href="/legal/processing" target="_blank" rel="noreferrer">
            {m.release_go_live_dpa()}
          </a>
          .
        </>
      ),
      yes: m.release_go_live_yes(),
      doing: m.release_starting(),
      run: () =>
        act('POST', '', {
          commit: checks && checks !== 'unread' ? checks.commit : '',
          accept: accepted,
        }),
    },
    back: {
      text: (
        <>
          {m.release_back_ask({ date: live.previous ? dateOf(live.previous.at) : '' })}{' '}
          {live.previous?.needsDatabase ? m.release_back_needs() : null}
        </>
      ),
      yes: m.release_back_yes(),
      doing: m.release_starting(),
      run: () => act('POST', '/back'),
    },
    data: {
      text: m.release_data_ask({ date: live.database ? dateOf(live.database.at) : '' }),
      yes: m.release_data_yes(),
      doing: m.release_data_doing(),
      run: () => act('POST', '/database', { name: written }),
    },
    remove: {
      text: m.release_live_remove_note({ host: hosting.name }),
      yes: m.release_remove_confirm(),
      doing: m.release_removing(),
      run: () => act('DELETE', ''),
    },
  };
  // The question goes with what it was about.
  const moot = (asked === 'data' && !live.database) || (asked === 'back' && !live.previous);
  const ask = asked && !moot && confirm[asked];

  return (
    <section className="box" aria-labelledby="live-h">
      <header className="box-h">
        <h2 id="live-h">{m.release_live()}</h2>
        <span className="sp" />
        <span className={last ? releaseClass(last.state) : 'state idle'} role="status">
          {moving ? <span className="live" aria-hidden="true" /> : <i aria-hidden="true" />}
          {last ? RELEASE_LABEL[last.state]() : m.release_none()}
        </span>
        <Fold id="app.live" title={m.release_live()} />
      </header>
      {moving && last ? <Progress release={last} host={hosting.name} live={!last.domain} /> : null}
      <div className={live.exists ? 'box-b rel' : 'box-b rel one'}>
        {live.exists ? (
          <a
            className={pictured ? 'shot' : 'shot no'}
            {...(live.address ? { href: live.address, target: '_blank', rel: 'noreferrer' } : {})}
          >
            {pictured ? (
              <img src={`${base}/${pictured.id}/image`} alt={m.release_live_image()} />
            ) : (
              m.release_live_image_none()
            )}
          </a>
        ) : null}
        <div className="stack">
          <p className="msg">{m.release_live_note()}</p>
          <dl className="sheet">
            <div>
              <dt>{m.release_address()}</dt>
              <dd>
                {live.address ? (
                  <a href={live.address} target="_blank" rel="noreferrer">
                    {hostOf(live.address)}
                  </a>
                ) : (
                  m.release_address_none()
                )}
              </dd>
            </div>
            {live.exists ? (
              <div>
                <dt>{m.release_host()}</dt>
                <dd className="rel-host">
                  <ToolLogo kind={hosting.kind} />
                  {[hosting.label, hosting.place].filter(Boolean).join(' · ')}
                </dd>
              </div>
            ) : null}
            <div>
              <dt>{live.address && !waiting ? m.release_content() : m.release_live_new()}</dt>
              <dd>
                {live.pending.length
                  ? live.pending.map((s) => (
                      <span key={s.id} className="rel-new">
                        {s.number} {s.title}
                      </span>
                    ))
                  : live.address
                    ? waiting
                      ? checks && checks !== 'unread' && checks.changes
                        ? m.release_live_outside()
                        : m.release_live_keys({ names: keys.join(', ') })
                      : last?.back
                        ? m.release_back_served()
                        : m.release_live_everything()
                    : m.release_live_first()}
              </dd>
            </div>
          </dl>
          {last?.state === 'failed' ? (
            <Failure slug={slug} release={last} served={Boolean(live.address)} />
          ) : null}
          {live.database?.needed && !moving ? (
            <p className="otl-w">{m.release_data_needed()}</p>
          ) : null}
          {live.restoredAt ? (
            <p className="otl-w">{m.release_data_done({ date: dateOf(live.restoredAt) })}</p>
          ) : null}
          {moving || !news || (ask && asked !== 'go') ? null : (
            <Checks
              slug={slug}
              checks={checks}
              accepted={accepted}
              onAccept={(id, on) =>
                setAccepted((all) => (on ? [...all, id] : all.filter((x) => x !== id)))
              }
            />
          )}
          {problem ? (
            <p className="err" role="alert">
              <Icon name="i-alert" />
              <span>{actionText(problem)}</span>
            </p>
          ) : null}
          {ask ? (
            <form
              className="stack"
              onSubmit={(event) => {
                event.preventDefault();
                void ask.run();
              }}
            >
              <p className="otl-w">{ask.text}</p>
              {asked === 'data' ? (
                <div className="field">
                  <label htmlFor="data-name">{m.release_data_name({ name })}</label>
                  <input
                    id="data-name"
                    className="in-t"
                    value={written}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(event) => setWritten(event.target.value)}
                  />
                </div>
              ) : null}
              <div className="acts">
                <button
                  type="submit"
                  autoFocus={asked !== 'data'}
                  className={asked === 'go' || asked === 'back' ? 'btn pri' : 'btn danger'}
                  disabled={busy || (asked === 'data' && written.trim() !== name)}
                >
                  {busy ? ask.doing : ask.yes}
                </button>
                <button type="button" className="btn ghost" onClick={() => setAsked(null)}>
                  {m.agents_cancel()}
                </button>
              </div>
            </form>
          ) : moving ? null : (
            <div className="acts">
              {last?.state === 'failed' && isRepairable(last.failure) && !last.fixSpec ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void act('POST', '/fix')}
                >
                  {m.release_fix()}
                </button>
              ) : null}
              {news && test ? (
                <button
                  type="button"
                  className="btn pri"
                  disabled={!ready || busy}
                  onClick={() => setAsked('go')}
                >
                  {m.release_go_live()}
                </button>
              ) : null}
              {live.previous ? (
                <button type="button" className="btn" onClick={() => setAsked('back')}>
                  {m.release_back()}
                </button>
              ) : null}
              {live.database ? (
                <button type="button" className="btn" onClick={() => setAsked('data')}>
                  {m.release_data()}
                </button>
              ) : null}
              {live.exists ? (
                <button type="button" className="btn ghost" onClick={() => setAsked('remove')}>
                  {m.release_live_remove()}
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Checks({
  slug,
  checks,
  accepted,
  onAccept,
}: Readonly<{
  slug: string;
  checks: Releases['checks'];
  accepted: string[];
  onAccept: (id: string, on: boolean) => void;
}>) {
  if (!checks || checks === 'unread')
    return (
      <p className="st-note" role="status">
        {checks ? m.release_checks_unread() : m.release_checks_reading()}
      </p>
    );
  return (
    <div className="rel-chk">
      <h3 id="checks-h">{m.release_checks()}</h3>
      <ul aria-labelledby="checks-h">
        {checks.checks.map((check) => (
          <li key={check.id} className={check.state}>
            <Icon
              name={check.state === 'ok' ? 'i-check' : check.state === 'warns' ? 'i-alert' : 'i-x'}
            />
            <div>
              <b>{CHECK_LABEL[check.id]()}</b>
              {check.reason ? <p>{checkWhy(check.reason, check.items)}</p> : null}
              {check.id === 'keys' && check.state === 'warns' ? (
                <a className="lnk" href={`/projects/${slug}?tab=tools&view=secrets`}>
                  {m.release_give_keys()}
                </a>
              ) : null}
              {check.state === 'warns' ? (
                <label className="terms">
                  <input
                    type="checkbox"
                    checked={accepted.includes(check.id)}
                    onChange={(event) => onAccept(check.id, event.target.checked)}
                  />
                  <span>{m.release_accept()}</span>
                </label>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
