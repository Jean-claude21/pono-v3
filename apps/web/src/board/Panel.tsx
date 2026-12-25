import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BRANDS, Icon } from '@pono/design';
import type {
  ProjectReleasesResponse,
  ProjectServersResponse,
  SpecDetailResponse,
} from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import { keyName } from '@/inbox/waiting.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { figure } from '@/improve/figures.ts';
import { dayLabel } from '@/roadmap/labels.ts';
import { tabOf, Views, type PageTab } from '@/shell/Tabs.tsx';
import { Criteria, Score } from '@/specs/Criteria.tsx';
import { gateNote, specFailure } from '@/specs/labels.ts';
import { answersOf, notedText, useDecision, type Answer } from '@/specs/useDecision.ts';
import { AskLine } from '@/tools/AgentAsks.tsx';
import { isLive, workProblem } from '@/works/labels.ts';
import { Shots } from '@/works/Shots.tsx';
import { shotsOf, useWork } from '@/works/useWork.ts';
import { CardState, cardTitle } from './Board.tsx';
import { Code } from './Code.tsx';
import { FROM_LABEL, moment, startText, stepText, type Card } from './labels.ts';
import { Log } from './Log.tsx';

const read = async <T,>(path: string): Promise<T | null> => {
  const response = await fetch(path, { credentials: 'same-origin' }).catch(() => null);
  return response?.ok ? ((await response.json().catch(() => null)) as T | null) : null;
};

export const Row = ({ name, children }: Readonly<{ name: string; children: ReactNode }>) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);

const Problem = ({ text }: Readonly<{ text: string | null }>) =>
  text ? (
    <p className="err" role="alert">
      <Icon name="i-alert" />
      <span>{text}</span>
    </p>
  ) : null;

interface PanelProps {
  card: Card;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

/** What stands behind a card, beside the board, and what the person can do about it (spec 053). */
export function Panel(props: Readonly<PanelProps>) {
  return props.card.specId ? <SpecPanel {...props} /> : <OtherPanel {...props} />;
}

function Frame({
  card,
  onClose,
  tabs,
  foot,
  children,
}: Readonly<{
  card: Card;
  onClose: () => void;
  tabs?: ReactNode;
  foot?: ReactNode;
  children: ReactNode;
}>) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <aside className="kd" aria-labelledby="kd-h">
      <header>
        <div>
          <a className="kp" href={`/projects/${card.project.slug}?tab=specs`}>
            {card.project.name}
          </a>
          <h2 id="kd-h" tabIndex={-1} ref={title}>
            {card.number ? <span className="num">{card.number} </span> : null}
            {cardTitle(card)}
          </h2>
        </div>
        <button type="button" className="kx" onClick={onClose} aria-label={m.board_close()}>
          <Icon name="i-x" />
        </button>
      </header>
      {tabs}
      <div className="kd-b">{children}</div>
      {foot ? <footer>{foot}</footer> : null}
    </aside>
  );
}

/** For a date field: the moment as the browser's own clock writes it. */
const forField = (at: Date) =>
  new Date(+at - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function SpecPanel({ card, onClose, onChanged }: Readonly<PanelProps>) {
  const id = card.specId!;
  const slug = card.project.slug;
  const [detail, setDetail] = useState<SpecDetailResponse | null | 'failed'>(null);
  const [tab, setTab] = useState('sum');
  const [form, setForm] = useState<null | 'change' | 'date'>(null);
  const [text, setText] = useState('');
  const [when, setWhen] = useState('');
  const [noted, setNoted] = useState<{ answer: Answer } | { text: string } | null>(null);
  const [pausing, setPausing] = useState(false);
  const [test, setTest] = useState<string | null>(null);
  const load = useCallback(async () => {
    const found = await read<SpecDetailResponse>(`/v1/specs/${id}?checks=0`);
    setDetail((before) => found ?? (before && before !== 'failed' ? before : 'failed'));
  }, [id]);
  // The board changed under the panel: what it says of the card is read again.
  useEffect(() => void load(), [load, card.lane, card.at]);
  const changed = async () => {
    await Promise.all([load(), onChanged()]);
  };
  const word = useDecision(id, changed);
  const spec = detail && detail !== 'failed' ? detail.spec : null;
  const work = useWork(spec?.lastWork?.id ?? null);
  const live = work ? isLive(work.work.state) : false;
  const wasLive = useRef(false);
  useEffect(() => {
    if (wasLive.current && !live) {
      setPausing(false);
      void changed();
    }
    wasLive.current = live;
    // Only the end of the agent's turn counts here.
  }, [live]);
  const delivered = spec?.state === 'on_staging';
  useEffect(() => {
    if (!delivered) return;
    void read<ProjectReleasesResponse>(`/v1/projects/${slug}/releases`).then((r) =>
      setTest(r?.address ?? null),
    );
  }, [delivered, slug]);
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  useEffect(() => {
    if (form) field.current?.focus();
  }, [form]);

  if (!spec || !detail || detail === 'failed')
    return (
      <Frame card={card} onClose={onClose}>
        {detail === 'failed' ? (
          <Problem text={m.error_network()} />
        ) : (
          <p className="st-note" role="status">
            {m.board_card_loading()}
          </p>
        )}
      </Frame>
    );

  const { canYes, canChange, changeFirst } = answersOf(spec);
  const planned = spec.gate === 'validate' && Boolean(spec.autostart?.at);
  const queued = spec.state === 'validated';
  const building = spec.state === 'in_progress' && (live || spec.askWaiting);
  const open = (next: typeof form) => {
    word.setProblem(null);
    setNoted(null);
    setForm(next);
  };
  async function answer(value: Answer, comment?: string) {
    setNoted(null);
    if (!(await word.decide(value, comment))) return;
    setNoted(building ? { text: m.board_noted_written() } : { answer: value });
    setForm(null);
    setText('');
  }
  async function start(route: 'first' | 'start-on', body: unknown, said: string) {
    setNoted(null);
    if (!(await word.act(route, body))) return;
    setNoted({ text: said });
    setForm(null);
  }
  async function pause() {
    setPausing(true);
    word.setProblem(null);
    const response = await sendJson('POST', `/v1/works/${spec!.lastWork!.id}/cancel`).catch(
      () => null,
    );
    if (response?.ok) return;
    const said = (await response?.json().catch(() => null)) as { error?: { code?: string } } | null;
    setPausing(false);
    word.setProblem(response ? workProblem(said?.error?.code) : m.error_network());
  }

  const button = (label: string, act: () => void, first = false, off = false) => (
    <button
      type="button"
      className={first ? 'btn pri' : 'btn'}
      disabled={word.busy || off}
      onClick={act}
    >
      {label}
    </button>
  );
  const actions =
    planned || queued ? (
      <>
        {button(
          m.board_start_now(),
          () => (planned ? void answer('yes') : void start('first', {}, m.board_noted_first())),
          true,
        )}
        {button(spec.notBefore || planned ? m.board_change_date() : m.board_choose_date(), () => {
          const at = spec.notBefore ?? spec.autostart?.at;
          setWhen(forField(at ? new Date(at) : new Date(Date.now() + 86_400_000)));
          open('date');
        })}
      </>
    ) : canChange ? (
      <>
        {canYes
          ? button(
              spec.gate === 'validate' ? m.spec_validate() : m.spec_yes_staging(),
              () => void answer('yes'),
              !changeFirst,
            )
          : null}
        {button(m.board_ask_change(), () => open('change'), changeFirst)}
      </>
    ) : building ? (
      <>
        {button(m.board_write(), () => open('change'))}
        {live
          ? button(
              pausing ? m.board_pausing() : m.board_pause(),
              () => void pause(),
              false,
              pausing || work?.work.state !== 'running',
            )
          : null}
      </>
    ) : card.effect ? (
      <a className="btn" href={`/projects/${slug}?tab=improve#goals`}>
        {m.board_see_goal()}
      </a>
    ) : delivered ? (
      <>
        {test ? (
          <a className="btn" href={test} target="_blank" rel="noreferrer">
            {m.board_open_test()}
          </a>
        ) : null}
        {card.online ? (
          <a className="btn" href={`/projects/${slug}?tab=publish`}>
            {m.board_go_back()}
          </a>
        ) : null}
      </>
    ) : null;

  const foot =
    form === 'change' ? (
      <form
        className="kd-f"
        onSubmit={(event) => {
          event.preventDefault();
          void answer('change', text);
        }}
      >
        <div className="field">
          <label htmlFor="kd-text">
            {building ? m.board_write_label() : m.spec_change_label()}
          </label>
          <textarea
            ref={field}
            id="kd-text"
            className="in-ta"
            rows={3}
            maxLength={8000}
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-describedby={building ? 'kd-hint' : undefined}
          />
          {building ? (
            <p id="kd-hint" className="st-note">
              {m.board_write_hint()}
            </p>
          ) : null}
        </div>
        <Problem text={word.problem} />
        <div className="acts">
          <button type="submit" className="btn pri" disabled={word.busy || text.trim().length < 3}>
            {building
              ? m.board_send()
              : spec.gate === 'validate'
                ? m.spec_change_build()
                : m.spec_change()}
          </button>
          {button(m.agents_cancel(), () => open(null))}
        </div>
      </form>
    ) : form === 'date' ? (
      <form
        className="kd-f"
        onSubmit={(event) => {
          event.preventDefault();
          const at = new Date(when);
          if (Number.isNaN(+at)) return word.setProblem(m.board_date_wrong());
          void start('start-on', { at: at.toISOString() }, m.board_noted_date());
        }}
      >
        <div className="field">
          <label htmlFor="kd-when">{m.board_date_label()}</label>
          <input
            ref={field}
            id="kd-when"
            type="datetime-local"
            className="in"
            min={forField(new Date())}
            value={when}
            onChange={(event) => setWhen(event.target.value)}
            aria-describedby="kd-when-hint"
          />
          <p id="kd-when-hint" className="st-note">
            {m.board_date_hint()}
          </p>
        </div>
        <Problem text={word.problem} />
        <div className="acts">
          <button type="submit" className="btn pri" disabled={word.busy || !when}>
            {m.board_date_keep()}
          </button>
          {spec.notBefore
            ? button(
                m.board_date_drop(),
                () => void start('start-on', { at: null }, gateNote({ ...spec, notBefore: null })!),
              )
            : null}
          {button(m.agents_cancel(), () => open(null))}
        </div>
      </form>
    ) : (
      <>
        {noted ? (
          <p className="kd-n" role="status">
            {'text' in noted ? noted.text : notedText(noted.answer, spec)}
          </p>
        ) : null}
        <Problem text={word.problem} />
        {actions}
      </>
    );

  const items: PageTab[] = [
    { key: 'sum', label: m.board_tab_sum() },
    { key: 'proof', label: m.board_tab_proof() },
    { key: 'code', label: m.board_tab_code() },
    { key: 'log', label: m.board_tab_log() },
  ];
  const current = tabOf(tab, items);
  const shots = shotsOf(work);
  const said = gateNote(spec);
  return (
    <Frame
      card={card}
      onClose={onClose}
      foot={noted || word.problem || form || actions ? foot : null}
      tabs={
        <div className="kd-t">
          <Views label={m.board_detail()} items={items} current={current} onSelect={setTab} />
        </div>
      }
    >
      {current === 'sum' ? (
        <>
          {shots.length && work ? (
            <Shots workId={work.work.id} shots={shots.slice(-1)} empty="" />
          ) : null}
          {spec.failure ? <Problem text={specFailure(spec.failure)} /> : null}
          {said ? <p className="msg">{said}</p> : null}
          {live ? (
            <p className="st-note">
              {spec.askWaiting ? m.board_pause_asked() : m.board_pause_note()}
            </p>
          ) : null}
          <Score spec={spec} />
          <dl className="kv">
            {card.effect ? (
              <>
                <Row name={card.effect.name[getLocale()]}>
                  {m.board_before_after({
                    before: figure(card.effect.before, card.effect, getLocale()) ?? '–',
                    after: figure(card.effect.after, card.effect, getLocale()) ?? '–',
                  })}
                </Row>
                <Row name={m.board_goal()}>
                  {(card.effect.better === 'up' ? m.board_goal_up : m.board_goal_down)({
                    target: figure(targetOf(card.effect), card.effect, getLocale())!,
                  })}
                </Row>
              </>
            ) : null}
            <Row name={m.board_origin()}>
              {spec.proposedBy === 'member' && spec.proposer
                ? m.shared_proposed_by({ login: spec.proposer })
                : FROM_LABEL[spec.proposedBy]()}
            </Row>
            {card.lane === 'doing' ? <Row name={m.board_now()}>{stepText(card)}</Row> : null}
            {card.lane === 'todo' ? <Row name={m.board_start()}>{startText(card)}</Row> : null}
            <Row name={m.board_changed()}>
              <time dateTime={spec.updatedAt}>{moment(spec.updatedAt)}</time>
            </Row>
          </dl>
          {card.effect ? <p className="st-note">{m.board_effect_note()}</p> : null}
          <a className="lnk" href={card.path}>
            {m.board_open_spec()}
          </a>
        </>
      ) : current === 'proof' ? (
        spec.criteria.length ? (
          <>
            <Score spec={spec} />
            <Criteria spec={spec} />
          </>
        ) : (
          <p className="st-note">{m.spec_criteria_none()}</p>
        )
      ) : current === 'code' ? (
        <Code spec={spec} live={live} />
      ) : (
        <Log slug={slug} detail={detail} />
      )}
    </Frame>
  );
}

/** Goals write a share in percent; a figure holds it as a part of one. */
const targetOf = ({ unit, target }: NonNullable<Card['effect']>) =>
  unit === 'share' ? target / 100 : target;

/** What is not a spec: a request of the agent, keys, a release, a figure, a work, a line of the plan. */
function OtherPanel({ card, onClose, onChanged }: Readonly<PanelProps>) {
  const kind = card.waiting?.kind;
  const link = (label: string, first = true) => (
    <a className={first ? 'btn pri' : 'btn'} href={card.path}>
      {label}
    </a>
  );
  const state = (
    <p>
      <CardState card={card} />
    </p>
  );
  if (kind === 'ask') return <AskPanel card={card} onClose={onClose} onChanged={onChanged} />;
  if (kind === 'secret')
    return (
      <Frame card={card} onClose={onClose} foot={link(m.board_keys_go())}>
        <p className="msg">{m.board_keys_text()}</p>
        <ul className="k-keys">
          {card.waiting!.names.map((name) => (
            <li key={name}>
              {keyName(name) ? <span>{keyName(name)}</span> : null}
              <code>{name}</code>
            </li>
          ))}
        </ul>
      </Frame>
    );
  if (card.plan)
    return (
      <Frame card={card} onClose={onClose} foot={link(m.board_see_plan(), false)}>
        {state}
        <p className="msg">
          {card.lane === 'todo' ? m.board_plan_text() : m.board_plan_read_text()}
        </p>
        <dl className="kv">
          {card.plan.phase ? <Row name={m.board_phase()}>{card.plan.phase}</Row> : null}
          {card.lane === 'todo' ? <Row name={m.board_start()}>{startText(card)}</Row> : null}
          {card.plan.due ? <Row name={m.board_due()}>{dayLabel(card.plan.due)}</Row> : null}
        </dl>
      </Frame>
    );
  if (!kind)
    return (
      <Frame card={card} onClose={onClose} foot={link(m.now_full_feed(), false)}>
        {state}
        <p className="msg">{m.board_work_text()}</p>
        <dl className="kv">
          {card.agent ? (
            <Row name={m.board_agent()}>
              <Icon name={BRANDS[card.agent]!.icon} /> {BRANDS[card.agent]!.name}
            </Row>
          ) : null}
          {card.at ? <Row name={m.board_start()}>{moment(card.at)}</Row> : null}
        </dl>
      </Frame>
    );
  const words: Partial<Record<typeof kind, string>> = {
    release: m.board_release_text(),
    signal: m.board_signal_text(),
    loop: m.board_loop_text(),
    goal: m.board_goal_text(),
    ring: m.board_ring_text(),
  };
  return (
    <Frame card={card} onClose={onClose} foot={link(m.board_open())}>
      {state}
      <p className="msg">{words[kind]}</p>
      {card.at ? (
        <dl className="kv">
          <Row name={m.board_waits()}>{m.inbox_since({ date: moment(card.at) })}</Row>
        </dl>
      ) : null}
    </Frame>
  );
}

type Ask = ProjectServersResponse['asks'][number];

/** The exact values the agent wants to send, and the person's word (spec 048), without leaving. */
function AskPanel({ card, onClose, onChanged }: Readonly<PanelProps>) {
  const slug = card.project.slug;
  const id = card.id.replace(/^ask:/, '');
  const [ask, setAsk] = useState<Ask | null | 'failed' | 'gone'>(null);
  const load = useCallback(async () => {
    const found = await read<ProjectServersResponse>(`/v1/projects/${slug}/servers`);
    setAsk(found ? (found.asks.find((a) => a.id === id) ?? 'gone') : 'failed');
  }, [slug, id]);
  useEffect(() => void load(), [load]);
  return (
    <Frame card={card} onClose={onClose}>
      {ask === null ? (
        <p className="st-note" role="status">
          {m.board_card_loading()}
        </p>
      ) : ask === 'failed' ? (
        <Problem text={m.error_network()} />
      ) : ask === 'gone' ? (
        <p className="msg">{m.board_ask_gone()}</p>
      ) : (
        <ul className="otl">
          <AskLine
            ask={ask}
            slug={slug}
            onAnswered={async () => {
              await Promise.all([load(), onChanged()]);
            }}
          />
        </ul>
      )}
    </Frame>
  );
}
