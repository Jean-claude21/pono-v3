import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { Icon, type IconName } from '@pono/design';
import * as m from '@/paraglide/messages.js';

export interface PageTab {
  key: string;
  label: string;
  icon?: IconName;
  count?: number;
  /** The count is what waits for the person. */
  todo?: boolean;
}

export interface PageTabsProps {
  items: PageTab[];
  current: string;
  onSelect: (key: string) => void;
}

/** What the address keeps of a page: its tab, and the view inside the tab (spec 038b). */
export interface PageSearch {
  tab?: string;
  view?: string;
}
const word = (value: unknown) =>
  typeof value === 'string' && /^[a-z_]{1,24}$/.test(value) ? value : undefined;
export function pageSearch(search: Record<string, unknown>): PageSearch {
  const [tab, view] = [word(search.tab), word(search.view)];
  return { ...(tab ? { tab } : {}), ...(view ? { view } : {}) };
}

/** The tab of the address when the page has it, else the first one. */
export const tabOf = (tab: string | undefined, items: readonly { key: string }[]): string =>
  items.find((item) => item.key === tab)?.key ?? items[0]!.key;

/** The tabs of a page, under its title: each one is an address, so back, reload and links work. */
export function PageTabs({ items, current, onSelect }: Readonly<PageTabsProps>) {
  // On a phone the row is longer than the screen: the tab that is open is always seen.
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const open = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (row.current && open)
      row.current.scrollLeft = open.offsetLeft - (row.current.clientWidth - open.offsetWidth) / 2;
  }, [current]);
  function select(event: MouseEvent, key: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onSelect(key);
  }
  return (
    <nav ref={row} className="pt" aria-label={m.tabs_label()}>
      {items.map((item) => (
        <a
          key={item.key}
          href={`?tab=${item.key}`}
          aria-current={item.key === current ? 'page' : undefined}
          onClick={(event) => select(event, item.key)}
        >
          {item.icon ? <Icon name={item.icon} /> : null}
          {item.label}
          {item.count ? (
            <span className={item.todo ? 'pt-n todo' : 'pt-n'}>{item.count}</span>
          ) : null}
        </a>
      ))}
    </nav>
  );
}

/** A tab's content. Hidden, not removed: a text begun in it is still there on the way back. */
export function Pane({ on, children }: Readonly<{ on: boolean; children: ReactNode }>) {
  return (
    <div className="pane" hidden={!on}>
      {children}
    </div>
  );
}

/** The views inside a tab. */
export function Views({
  label,
  items,
  current,
  onSelect,
}: Readonly<{
  label: string;
  items: PageTab[];
  current: string;
  onSelect: (key: string) => void;
}>) {
  return (
    <div className="seg views" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          className={item.key === current ? 'on' : undefined}
          aria-pressed={item.key === current}
          onClick={() => onSelect(item.key)}
        >
          {item.label}
          {item.count ? <span className="num"> {item.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
