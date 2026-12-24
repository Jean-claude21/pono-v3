import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@pono/design';
import { MEASURE_PERIODS, type MeasuresResponse, type SignalsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { Views } from '@/shell/Tabs.tsx';
import { problemText } from '@/tools/labels.ts';
import { send } from '@/tools/useTools.ts';
import { changeOf, figure, partOf } from './figures.ts';
import { signalProblem } from '@/releases/labels.ts';
import { dateOf } from '@/releases/parts.tsx';

type Act = 'setup' | 'again' | 'figure';
type Send = (path: Act, what?: string) => Promise<boolean>;

/** The figures of the site online, beside the period before (specs 041, 041b). It names no measure itself. */
export function Measures({
  slug,
  watching,
  moved,
}: Readonly<{ slug: string; watching: boolean; moved: SignalsResponse }>) {
  const [days, setDays] = useState<number>(MEASURE_PERIODS[0]);
  const [read, setRead] = useState<MeasuresResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<Act | null>(null);
  const [problem, setProblem] = useState<{ path: Act; code: string } | null>(null);
  const base = `/v1/projects/${slug}/measures`;
  const load = useCallback(async () => {
    const response = await fetch(`${base}?days=${days}`, { credentials: 'same-origin' }).catch(
      () => null,
    );
    setFailed(!response?.ok);
    if (response?.ok) setRead((await response.json()) as MeasuresResponse);
  }, [base, days]);
  // Only while somebody looks: this is what reads the tool.
  useEffect(() => {
    if (watching) void load();
  }, [watching, load, moved]);

  async function act(path: Act, what?: string): Promise<boolean> {
    setBusy(path);
    const refused = await send('POST', `${base}/${path}`, { locale: getLocale(), what });
    setProblem(refused ? { path, code: refused } : null);
    await load();
    setBusy(null);
    return !refused;
  }

  return (
    <section id="measures" className="box" aria-labelledby="measures-h">
      <header className="box-h">
        <h2 id="measures-h">{m.measures_title()}</h2>
        <span className="sp" />
        <Views
          label={m.measures_period()}
          items={MEASURE_PERIODS.map((n) => ({
            key: String(n),
            label: m.measures_days({ count: String(n) }),
          }))}
          current={String(days)}
          onSelect={(key) => setDays(Number(key))}
        />
      </header>
      {read ? (
        <>
          <Table read={read} stale={read.days !== days} />
          {read.tops
            .filter((top) => top.rows.length)
            .map((top) => (
              <Top key={top.key} top={top} />
            ))}
          <div className="box-b stack">
            <About slug={slug} read={read} busy={busy} act={act} />
            {problem && problem.path !== 'figure' ? <Refused code={problem.code} /> : null}
          </div>
          <div className="box-b stack">
            <h3 className="sub-h">{m.measures_group_app()}</h3>
            <OwnFigures slug={slug} read={read} busy={busy} act={act} />
            {problem?.path === 'figure' ? <Refused code={problem.code} /> : null}
          </div>
        </>
      ) : (
        <p className="pg-empty" role="status">
          {failed ? m.error_network() : m.tools_loading()}
        </p>
      )}
    </section>
  );
}

const GROUPS = [
  ['audience', m.measures_group_audience],
  ['app', m.measures_group_app],
  ['pono', m.measures_group_pono],
] as const;

function Table({ read, stale }: Readonly<{ read: MeasuresResponse; stale: boolean }>) {
  const count = String(read.days);
  return (
    <table className="tbl fig" aria-busy={stale}>
      <thead>
        <tr>
          <th scope="col">{m.measures_what()}</th>
          <th scope="col" className="r">
            {m.measures_now({ count })}
          </th>
          <th scope="col" className="r">
            {m.measures_before({ count })}
          </th>
          <th scope="col" className="r">
            {m.measures_change()}
          </th>
        </tr>
      </thead>
      {GROUPS.map(([source, title]) => {
        const rows = read.measures.filter((measure) => measure.source === source);
        return rows.length ? (
          <tbody key={source}>
            <tr className="fig-g">
              <th scope="rowgroup" colSpan={4}>
                {title()}
              </th>
            </tr>
            {rows.map((measure) => (
              <Row key={measure.key} measure={measure} />
            ))}
          </tbody>
        ) : null;
      })}
    </table>
  );
}

function Row({ measure }: Readonly<{ measure: MeasuresResponse['measures'][number] }>) {
  const lang = getLocale();
  const change = changeOf(measure, lang);
  return (
    <tr>
      <th scope="row">{measure.name[lang]}</th>
      <td className="r num">
        <Figure text={figure(measure.now, measure, lang)} strong />
      </td>
      <td className="r num">
        <Figure text={figure(measure.before, measure, lang)} />
      </td>
      <td className={`r num ${change.way}`}>
        {change.text ?? <span aria-label={m.measures_no_change()}>–</span>}
        {change.way === 'good' || change.way === 'bad' ? (
          <span className="sr">
            {' '}
            {change.way === 'good' ? m.measures_better() : m.measures_worse()}
          </span>
        ) : null}
      </td>
    </tr>
  );
}

function Figure({ text, strong }: Readonly<{ text: string | null; strong?: boolean }>) {
  if (text === null) return <span className="none">{m.measures_unknown()}</span>;
  return strong ? <b>{text}</b> : text;
}

function Top({ top }: Readonly<{ top: MeasuresResponse['tops'][number] }>) {
  const lang = getLocale();
  const most = Math.max(...top.rows.map((row) => row.value));
  return (
    <div className="box-b fig-top">
      <h3 className="sub-h">{top.name[lang]}</h3>
      <ol>
        {top.rows.map((row) => (
          <li key={row.name}>
            <span className="fig-n">{row.name}</span>
            <span className="num">{figure(row.value, { unit: 'count' }, lang)}</span>
            <i aria-hidden="true" style={{ width: partOf(row.value, most) }} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Where the figures come from, or the one thing missing to have some. */
function About({
  slug,
  read,
  busy,
  act,
}: Readonly<{
  slug: string;
  read: MeasuresResponse;
  busy: Act | null;
  act: Send;
}>) {
  const { tool } = read;
  if (!tool)
    return (
      <>
        <p className="msg">{m.measures_no_tool()}</p>
        <div className="acts">
          <a className="btn" href={`/projects/${slug}?tab=tools&view=tools`}>
            {m.measures_choose_tool()}
          </a>
        </div>
      </>
    );
  return (
    <>
      {read.problem ? (
        <>
          <p className="otl-w">
            {m.measures_failed({ name: tool.name })} {problemText(read.problem)}{' '}
            {read.readAt ? m.measures_kept({ date: dateOf(read.readAt) }) : m.measures_not_zero()}
          </p>
          <div className="acts">
            <Again busy={busy} act={act} />
            <a className="btn ghost" href="/connections?tab=tools">
              {m.tool_see_account()}
            </a>
          </div>
        </>
      ) : null}
      {read.setupSpec ? (
        <p className="otl-w">
          {m.measures_setup_doing()}{' '}
          <a className="lnk" href={`/projects/${slug}/specs/${read.setupSpec}`}>
            {m.release_see_spec()}
          </a>
        </p>
      ) : !read.ready ? (
        <>
          <p className="otl-w">{m.measures_setup_missing()}</p>
          <div className="acts">
            <button
              type="button"
              className="btn"
              disabled={busy !== null}
              onClick={() => void act('setup')}
            >
              {busy === 'setup' ? m.release_starting() : m.measures_setup()}
            </button>
          </div>
        </>
      ) : read.sending ? null : (
        <p className="otl-w">{m.measures_next_release()}</p>
      )}
      {read.empty && read.sending && !read.problem ? (
        <>
          <p className="msg">{m.measures_empty({ name: tool.name })}</p>
          <div className="acts">
            <Again busy={busy} act={act} />
          </div>
        </>
      ) : null}
      <p className="st-note">
        {read.readAt && !read.problem
          ? m.measures_read({ name: tool.name, date: dateOf(read.readAt) })
          : null}{' '}
        {tool.page ? (
          <a className="lnk" href={tool.page} target="_blank" rel="noreferrer">
            {m.measures_see({ name: tool.name })}
          </a>
        ) : null}
      </p>
    </>
  );
}

function Again({ busy, act }: Readonly<{ busy: Act | null; act: Send }>) {
  return (
    <button
      type="button"
      className="btn"
      disabled={busy !== null}
      onClick={() => void act('again')}
    >
      {busy === 'again' ? m.measures_reading() : m.measures_again()}
    </button>
  );
}

function Refused({ code }: Readonly<{ code: string }>) {
  return (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      <span>{signalProblem(code)}</span>
    </p>
  );
}

/** What the application tells of itself (041b), or what it waits for; and one more figure to ask. */
function OwnFigures({
  slug,
  read,
  busy,
  act,
}: Readonly<{ slug: string; read: MeasuresResponse; busy: Act | null; act: Send }>) {
  const { app } = read;
  const [what, setWhat] = useState('');
  const some = read.measures.some((measure) => measure.source === 'app');
  const waits = app.problem === 'figures_next_release';
  return (
    <>
      {app.setupSpec ? (
        <p className="otl-w">
          {m.figures_doing()}{' '}
          <a className="lnk" href={`/projects/${slug}/specs/${app.setupSpec}`}>
            {m.release_see_spec()}
          </a>
        </p>
      ) : null}
      {waits ? (
        <p className="otl-w">{m.figures_next_release()}</p>
      ) : app.problem ? (
        <p className="otl-w">
          {app.problem === 'figures_refused' ? m.figures_refused() : m.figures_unreachable()}{' '}
          {app.readAt ? m.measures_kept({ date: dateOf(app.readAt) }) : m.measures_not_zero()}
        </p>
      ) : !app.ready ? (
        app.setupSpec ? null : (
          <p className="msg">{m.figures_none_yet()}</p>
        )
      ) : some && app.readAt ? (
        <p className="st-note">{m.figures_read({ date: dateOf(app.readAt) })}</p>
      ) : app.setupSpec ? null : (
        <p className="msg">{m.figures_empty()}</p>
      )}
      {(app.problem && !waits) || app.empty ? (
        <div className="acts">
          <Again busy={busy} act={act} />
        </div>
      ) : null}
      <form
        className="fig-ask"
        onSubmit={(event) => {
          event.preventDefault();
          void act('figure', what).then((asked) => asked && setWhat(''));
        }}
      >
        <div className="field">
          <label htmlFor="figure-what">{m.figures_ask()}</label>
          <input
            id="figure-what"
            className="in-t"
            autoComplete="off"
            value={what}
            maxLength={200}
            placeholder={m.figures_ask_example()}
            aria-describedby="figure-help"
            onChange={(event) => setWhat(event.target.value)}
          />
        </div>
        <button type="submit" className="btn" disabled={busy !== null || what.trim().length < 3}>
          {busy === 'figure' ? m.release_starting() : m.figures_add()}
        </button>
        <p id="figure-help" className="st-note">
          {m.figures_ask_help()}
        </p>
      </form>
    </>
  );
}
