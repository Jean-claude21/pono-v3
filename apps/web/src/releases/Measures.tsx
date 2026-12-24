import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@pono/design';
import { MEASURE_PERIODS, type MeasuresResponse, type SignalsResponse } from '@pono/contracts';
import { getLocale } from '@/paraglide/runtime.js';
import * as m from '@/paraglide/messages.js';
import { Views } from '@/shell/Tabs.tsx';
import { problemText } from '@/tools/labels.ts';
import { send } from '@/tools/useTools.ts';
import { changeOf, figure, partOf } from './figures.ts';
import { signalProblem } from './labels.ts';
import { dateOf } from './parts.tsx';

/** Who comes to the site online, beside the period before (spec 041). It names no measure itself. */
export function Measures({
  slug,
  watching,
  moved,
}: Readonly<{ slug: string; watching: boolean; moved: SignalsResponse }>) {
  const [days, setDays] = useState<number>(MEASURE_PERIODS[0]);
  const [read, setRead] = useState<MeasuresResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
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

  async function act(path: 'setup' | 'again') {
    setBusy(path);
    setProblem(await send('POST', `${base}/${path}`, { locale: getLocale() }));
    await load();
    setBusy(null);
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
            {problem ? (
              <p className="err" role="alert">
                <Icon name="i-alert" />
                <span>{signalProblem(problem)}</span>
              </p>
            ) : null}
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

function Table({ read, stale }: Readonly<{ read: MeasuresResponse; stale: boolean }>) {
  const lang = getLocale();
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
      <tbody>
        {read.measures.map((measure) => {
          const change = changeOf(measure, lang);
          return (
            <tr key={`${measure.source} ${measure.key}`}>
              <th scope="row">{measure.name[lang]}</th>
              <td className="r num">
                <Figure text={figure(measure.now, measure.unit, lang)} strong />
              </td>
              <td className="r num">
                <Figure text={figure(measure.before, measure.unit, lang)} />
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
        })}
      </tbody>
    </table>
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
            <span className="num">{figure(row.value, 'count', lang)}</span>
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
  busy: string | null;
  act: (path: 'setup' | 'again') => Promise<void>;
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
            <button
              type="button"
              className="btn"
              disabled={busy !== null}
              onClick={() => void act('again')}
            >
              {busy === 'again' ? m.measures_reading() : m.measures_again()}
            </button>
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
            <button
              type="button"
              className="btn"
              disabled={busy !== null}
              onClick={() => void act('again')}
            >
              {busy === 'again' ? m.measures_reading() : m.measures_again()}
            </button>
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
