import { useEffect, useState, type ReactNode } from 'react';
import { BRANDS, Icon } from '@pono/design';
import type { LatestShot } from '@/inbox/ProjectShot.tsx';
import { decisionTitle } from '@/inbox/waiting.ts';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { figure } from '@/improve/figures.ts';
import { Views } from '@/shell/Tabs.tsx';
import { hueOf } from '@/shell/Tile.tsx';
import { captureUrl } from '@/works/Shots.tsx';
import { COLUMNS, placeOfCard, type Column } from './columns.ts';
import {
  COLUMN_LABEL,
  COLUMN_NOTE,
  COLUMN_TONE,
  shortDate,
  startText,
  stepText,
  UNDER_LABEL,
  WAIT_LABEL,
  type Card,
} from './labels.ts';
import { Panel } from './Panel.tsx';
import type { BoardRead } from './useBoard.ts';

/** Enough to see what a lane holds; the others are one click away. */
const FEW = 5;

const moreText = (count: number) =>
  count === 1 ? m.board_more_one() : m.board_more({ count: String(count) });

export const cardTitle = (card: Card) =>
  card.waiting ? decisionTitle({ names: card.waiting.names, subject: card.title }) : card.title;

/** Where a card stands, in its lane's words. */
export function CardState({ card }: Readonly<{ card: Card }>) {
  if (card.lane === 'todo')
    return card.start?.failure ? (
      <span className="state bad">
        <i aria-hidden="true" />
        {startText(card)}
      </span>
    ) : (
      <span className="k-when">
        <Icon name="i-clock" />
        {startText(card)}
      </span>
    );
  const [tone, text] =
    card.lane === 'doing'
      ? ['state run', stepText(card)]
      : card.waiting
        ? ['state wait', WAIT_LABEL[card.waiting.kind]()]
        : card.effect
          ? card.effect.reached
            ? ['state ok', m.board_reached()]
            : ['state idle', m.board_not_reached()]
          : card.plan
            ? ['state ok', m.board_plan_done()]
            : card.measuring
              ? ['state run', m.board_measuring()]
              : ['state ok', card.online ? m.board_online() : m.board_testing()];
  return (
    <span className={tone}>
      <i aria-hidden="true" />
      {text}
    </span>
  );
}

function CardButton({
  card,
  named,
  on,
  onOpen,
}: Readonly<{ card: Card; named: boolean; on: boolean; onOpen: () => void }>) {
  const brand = card.lane === 'doing' && card.agent ? BRANDS[card.agent] : undefined;
  return (
    <button
      type="button"
      className={on ? 'kc is-on' : 'kc'}
      data-card={card.id}
      aria-pressed={on}
      onClick={onOpen}
    >
      {named ? (
        <span className={`kp ${hueOf(card.project.slug)}`}>
          <i aria-hidden="true" />
          {card.project.name}
        </span>
      ) : null}
      <b>
        {card.number ? <span className="num tech">{card.number} </span> : null}
        {cardTitle(card)}
      </b>
      {card.effect ? (
        <span className="kn">
          <span className="num">{figure(card.effect.before, card.effect, getLocale()) ?? '–'}</span>
          <Icon name="i-arrow" />
          <span className="num">{figure(card.effect.after, card.effect, getLocale()) ?? '–'}</span>
        </span>
      ) : null}
      <span className="kf">
        <CardState card={card} />
        {brand ? (
          <span className="k-ag" title={brand.name}>
            <Icon name={brand.icon} />
          </span>
        ) : (card.lane === 'you' || card.lane === 'done') && card.at ? (
          <time className="num" dateTime={card.at}>
            {shortDate(card.at)}
          </time>
        ) : null}
      </span>
    </button>
  );
}

/**
 * The board (specs 053, 071) in four columns: what the person chooses, what the agent does and what
 * comes next, what waits for a yes, what is measured and delivered. The card opens over its side.
 */
export function Board({
  read,
  planned = [],
  slug,
  shots = [],
  bar,
  onChanged,
}: Readonly<{
  read: BoardRead;
  /** What the project's plan alone holds. */
  planned?: Card[];
  slug?: string;
  shots?: readonly LatestShot[];
  /** What stands before the board's own choices. */
  bar?: ReactNode;
  onChanged?: () => void;
}>) {
  const [open, setOpen] = useState<string | null>(null);
  const [kept, setKept] = useState<Card | null>(null);
  const [lane, setLane] = useState<Column>('decide');
  const [whole, setWhole] = useState<string[]>([]);
  const [group, setGroup] = useState('state');
  const [only, setOnly] = useState('');
  const all: Card[] = [...(read.cards ?? []), ...planned];
  const projects = [...new Map(all.map((c) => [c.project.slug, c.project.name])).entries()].sort(
    ([, a], [, b]) => a.localeCompare(b, getLocale()),
  );
  // Its last card gone, a project is no longer a choice.
  const chosen = projects.some(([key]) => key === only) ? only : '';
  const cards = chosen ? all.filter((c) => c.project.slug === chosen) : all;
  // An answered request leaves the board: its panel stays, with what came of it.
  const card = open ? (all.find((c) => c.id === open) ?? kept) : null;

  function show(next: Card) {
    setKept(next);
    setOpen(open === next.id ? null : next.id);
  }
  function close() {
    const id = open;
    setOpen(null);
    // Back where they were: the card, wherever it is now, else the board.
    requestAnimationFrame(() => {
      const target =
        document.querySelector<HTMLElement>(`[data-card="${CSS.escape(id ?? '')}"]`) ??
        document.querySelector<HTMLElement>('.kmain');
      target?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    if (!open) return;
    document
      .querySelector(`[data-card="${CSS.escape(open)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [open]);

  const button = (c: Card, named: boolean) => (
    <CardButton key={c.id} card={c} named={named} on={open === c.id} onOpen={() => show(c)} />
  );
  const many = !slug;
  const inColumn = (key: Column, under?: 'next' | 'kept') =>
    cards.filter((c) => {
      const place = placeOfCard(c);
      return place.column === key && place.under === under;
    });
  /** The first cards of a list, and the way to the others. */
  const few = (key: string, list: Card[]) => {
    const shown = whole.includes(key) ? list : list.slice(0, FEW);
    return (
      <>
        {shown.map((c) => button(c, many))}
        {list.length > shown.length ? (
          <button type="button" className="lnk" onClick={() => setWhole([...whole, key])}>
            {moreText(list.length - shown.length)}
          </button>
        ) : null}
      </>
    );
  };
  const lanes = (
    <>
      <div className="kl-pick">
        <Views
          label={m.board_lane()}
          items={COLUMNS.map((key) => ({
            key,
            label: COLUMN_LABEL[key](),
            count: inColumn(key).length,
          }))}
          current={lane}
          onSelect={(key) => setLane(key as Column)}
        />
      </div>
      <div className="kb">
        {COLUMNS.map((key) => {
          const under = key === 'doing' ? 'next' : key === 'measure' ? 'kept' : null;
          const list = inColumn(key);
          const rest = under ? inColumn(key, under) : [];
          return (
            <section
              key={key}
              className={`kl${lane === key ? ' cur' : ''}`}
              aria-labelledby={`kl-${key}`}
            >
              <h3 id={`kl-${key}`}>
                <i className={`gl ${COLUMN_TONE[key]}`} aria-hidden="true" />
                {COLUMN_LABEL[key]()} <span className="num">{list.length}</span>
              </h3>
              <p className="kl-n">{COLUMN_NOTE[key]()}</p>
              {few(key, list)}
              {list.length || rest.length ? null : <p className="ke">{m.board_empty()}</p>}
              {under && rest.length ? (
                <>
                  <h4>
                    {UNDER_LABEL[under]()} <span className="num">{rest.length}</span>
                  </h4>
                  {few(under, rest)}
                </>
              ) : null}
            </section>
          );
        })}
      </div>
    </>
  );
  const moving = (key: string) =>
    cards.filter((c) => c.project.slug === key && c.lane !== 'done').length;
  const byProject = (
    <div className="kg" role="table" aria-label={m.board_label()}>
      <div className="kg-h" role="row">
        <span role="columnheader">{m.board_project()}</span>
        {COLUMNS.map((key) => (
          <span key={key} role="columnheader">
            {COLUMN_LABEL[key]()}
          </span>
        ))}
      </div>
      {projects
        .filter(([key]) => !chosen || key === chosen)
        .sort(([a], [b]) => moving(b) - moving(a))
        .map(([key, name]) => {
          const shot = shots.find((s) => s.slug === key);
          const href = `/projects/${key}?tab=work`;
          return (
            <div key={key} className="kg-r" role="row">
              <span role="rowheader">
                <a href={href}>
                  {shot ? (
                    <img src={captureUrl(shot.workId, shot.key)} alt="" loading="lazy" />
                  ) : null}
                  <b>{name}</b>
                </a>
              </span>
              {COLUMNS.map((at) => {
                const list = [undefined, 'next' as const, 'kept' as const]
                  .flatMap((under) => inColumn(at, under))
                  .filter((c) => c.project.slug === key);
                const shown = list.slice(0, 2);
                return (
                  <div key={at} role="cell" className={list.length ? undefined : 'none'}>
                    <span className="kg-l" aria-hidden="true">
                      {COLUMN_LABEL[at]()}
                    </span>
                    {shown.map((c) => button(c, false))}
                    {list.length > shown.length ? (
                      <a className="lnk" href={href}>
                        {moreText(list.length - shown.length)}
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          );
        })}
    </div>
  );

  return (
    <div className={card ? 'kwrap open' : 'kwrap'}>
      <div className="kmain" tabIndex={-1} role="region" aria-label={m.board_label()}>
        {bar || projects.length > 1 ? (
          <div className="kbar">
            {bar}
            {many && projects.length > 1 ? (
              <>
                <Views
                  label={m.board_group()}
                  items={[
                    { key: 'state', label: m.board_by_state() },
                    { key: 'project', label: m.board_by_project() },
                  ]}
                  current={group}
                  onSelect={setGroup}
                />
                <label className="kfil">
                  <span>{m.board_project()}</span>
                  <select
                    className="sel"
                    value={chosen}
                    onChange={(event) => setOnly(event.target.value)}
                  >
                    <option value="">{m.board_all_projects()}</option>
                    {projects.map(([key, name]) => (
                      <option key={key} value={key}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : null}
          </div>
        ) : null}
        {read.failed ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>
              {m.board_failed()}{' '}
              <button type="button" className="lnk" onClick={() => void read.load()}>
                {m.board_retry()}
              </button>
            </span>
          </p>
        ) : null}
        {read.cards ? (
          many && group === 'project' ? (
            byProject
          ) : (
            lanes
          )
        ) : read.failed ? null : (
          <p className="ke" role="status">
            {m.board_loading()}
          </p>
        )}
      </div>
      {card ? (
        <Panel
          key={card.id}
          card={card}
          onClose={close}
          onChanged={async () => {
            await read.load();
            onChanged?.();
          }}
        />
      ) : null}
    </div>
  );
}
