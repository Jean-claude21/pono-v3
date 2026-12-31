import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { BRANDS, type IconName } from '@pono/design';
import * as m from '@/paraglide/messages.js';
import { CHECK_NAME } from '@/specs/Steps.tsx';
import type { Layout, Word } from './layout.ts';
import {
  CHECK_ICON,
  inOrder,
  isSource,
  LEVEL_NAME,
  listening,
  STATIONS,
  type Agent,
} from './stations.ts';
import type { FactoryRead } from './useFactory.ts';

const WORD: Record<Word, (tall: boolean) => string> = {
  done: m.factory_word_done,
  fix: m.factory_word_fix,
  again: (tall) => (tall ? m.factory_word_again_short() : m.factory_word_again()),
};

/** The factory of a project, drawn: each station is a button that opens its setting. */
export function Drawing({
  layout,
  read,
  agents,
  current,
  onSelect,
}: Readonly<{
  layout: Layout;
  read: FactoryRead;
  agents: readonly Agent[];
  current: string;
  onSelect: (id: string) => void;
}>) {
  const mark = useId();
  const { tall } = layout;
  const heard = listening(read);
  const alone = read.autonomy.settings.level === 'test';
  const order = inOrder(agents, read.autonomy.settings.first);

  const symbol = (name: IconName, x: number, y: number) => (
    <use
      href={`#${name}`}
      className={name.startsWith('l-') ? 'lgo' : 'icn'}
      x={x}
      y={y}
      width={18}
      height={18}
    />
  );
  const text = (kind: string, x: number, y: number, said: string) => (
    <text className={kind} x={x} y={y}>
      {said}
    </text>
  );

  function station(id: string) {
    const [x, y, w, h] = layout.at[id]!;
    const level = read.steps.steps.find((s) => s.id === id)?.level;
    const known = STATIONS[id];
    const name = level ? (CHECK_NAME[id]?.() ?? id) : known!.name();
    let label = name;
    let cut = false;
    let body: ReactNode = <rect className="nb" x={x} y={y} width={w} height={h} rx={4} />;
    if (level) {
      label = m.check_line({ name, said: LEVEL_NAME[level]() });
      cut = level === 'off';
      body = (
        <>
          {body}
          {tall ? null : symbol(CHECK_ICON[id] ?? 'i-check', x + 10, y + 11)}
          {text('nt', x + 10, y + (tall ? 26 : 50), name)}
          <rect
            className={`flv is-${level}`}
            x={x + 10}
            y={y + (tall ? 42 : 62)}
            width={8}
            height={8}
            rx={1.5}
          />
          {text('ns', x + 23, y + (tall ? 50 : 70), LEVEL_NAME[level]())}
        </>
      );
    } else if (id === 'yes_plan' || id === 'yes_live') {
      cut = id === 'yes_plan' && alone;
      label = known!.sub();
      const [cx, cy] = [x + w / 2, y + h / 2];
      body = (
        <>
          <path
            className="nb gate"
            d={`M${cx} ${y} L${x + w} ${cy} L${cx} ${y + h} L${x} ${cy}Z`}
          />
          <text className="nt" textAnchor="middle" x={cx} y={cy + 4}>
            {cut ? m.factory_yes_none() : name}
          </text>
        </>
      );
    } else if (isSource(id)) {
      cut = !heard[id];
      label = cut ? m.factory_not_heard({ name }) : m.factory_heard({ name });
      body = (
        <>
          {body}
          {symbol(known!.icon, x + 12, y + 15)}
          {text('nt', x + 40, y + 21, name)}
          {text('ns', x + 40, y + 37, cut ? m.factory_cut() : known!.sub())}
        </>
      );
    } else if (id === 'build') {
      body = (
        <>
          {body}
          {text('nt big', x + 16, y + 30, name)}
          {text('ns', x + 16, y + 49, known!.sub())}
          {order.length ? null : text('ns', x + 16, y + h - 19, m.factory_agent_none())}
          {order.map((agent, i) => {
            const brand = BRANDS[agent]!;
            // Three agents or more: the first by its name, the others by their logos.
            const many = order.length > 2;
            const at = x + 16 + (many && i ? 120 + (i - 1) * 32 : i * 118);
            return (
              <g key={agent}>
                <title>{brand.name}</title>
                {symbol(brand.icon, at, y + h - 32)}
                {many && i
                  ? null
                  : text(
                      'ns',
                      at + 24,
                      y + h - 19,
                      i ? m.factory_agent_then({ name: brand.name }) : brand.name,
                    )}
              </g>
            );
          })}
        </>
      );
    } else
      body = (
        <>
          {body}
          {symbol(known!.icon, x + (tall ? 14 : 12), y + (tall ? 23 : 14))}
          {text('nt', x + (tall ? 44 : 12), y + (tall ? 28 : 58), name)}
          {text('ns', x + (tall ? 44 : 12), y + (tall ? 45 : 77), known!.sub())}
        </>
      );
    const press = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      onSelect(id);
    };
    return (
      <g
        key={id}
        className={`nd${current === id ? ' is-on' : ''}${cut ? ' is-cut' : ''}`}
        role="button"
        tabIndex={0}
        data-station={id}
        aria-label={label}
        aria-pressed={current === id}
        onClick={() => onSelect(id)}
        onKeyDown={press}
      >
        {body}
      </g>
    );
  }

  const [gx, gy, gw, gh] = layout.group;
  const checks = read.steps.steps.map((s) => s.id);
  // In the order of the road, for the keyboard as for the eye.
  const road = ['word', 'plan', 'issue', 'crash', 'figure', 'sort', 'spec', 'yes_plan', 'build'];
  return (
    <svg
      className={tall ? 'fac tall' : 'fac wide'}
      viewBox={`-2 -2 ${layout.w + 4} ${layout.h + 4}`}
      role="group"
      aria-label={m.factory_drawing()}
    >
      <defs>
        <marker
          id={mark}
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="8"
          markerHeight="8"
          orient="auto"
        >
          <path d="M1 1L7 4L1 7" className="hd" />
        </marker>
      </defs>
      {layout.lines.map((line) => (
        <path
          key={line.d}
          className={`fln${line.source && !heard[line.source] ? ' is-cut' : ''}${line.back ? ' ret' : ''}`}
          d={line.d}
          {...(line.arrow ? { markerEnd: `url(#${mark})` } : {})}
        />
      ))}
      <rect className="gr" x={gx} y={gy} width={gw} height={gh} rx={4} />
      {text('nt', gx + 14, gy + 28, m.factory_checks())}
      {layout.words.map(({ x, y, word, anchor }) => (
        <text key={word} className="ns" x={x} y={y} textAnchor={anchor}>
          {WORD[word](tall)}
        </text>
      ))}
      {tall ? null : text('ns', 0, 8, m.factory_wakes())}
      {[...road, ...checks, 'test', 'yes_live', 'online', 'measure'].map(station)}
    </svg>
  );
}
