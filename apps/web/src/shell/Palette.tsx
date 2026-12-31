import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Icon, type IconName } from '@pono/design';
import type { BoardCard, BoardResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import type { MenuProject } from './menu.ts';
import type { Tab } from './places.ts';

interface Place {
  icon: IconName;
  label: string;
  note: string;
  href: string;
}

export const TAB_LABEL: Record<Tab, () => string> = {
  goal: m.tab_goal,
  work: m.tab_work,
  app: m.tab_app,
  tools: m.tab_tools,
  settings: m.tab_settings,
};
export const TAB_ICON: Record<Tab, IconName> = {
  goal: 'i-goal',
  work: 'i-board',
  app: 'i-app',
  tools: 'i-plug',
  settings: 'i-sliders',
};

const flat = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const MOST = 40;

/** Go anywhere from the keyboard: a page, a project, a tab of it, a piece of work (071). */
export function Palette({
  pages,
  projects,
  slug,
  onClose,
}: Readonly<{
  pages: Place[];
  projects: readonly MenuProject[];
  /** The project on screen: its tabs come first. */
  slug?: string;
  onClose: () => void;
}>) {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const [cards, setCards] = useState<BoardCard[]>([]);
  const list = useRef<HTMLUListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let alive = true;
    field.current?.focus();
    fetch('/v1/me/board', { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<BoardResponse>) : null))
      .catch(() => null)
      .then((read) => {
        if (alive && read) setCards(read.cards);
      });
    return () => {
      alive = false;
    };
  }, []);

  const places = useMemo(() => {
    const here = projects.find((p) => p.slug === slug);
    const tabs = here
      ? (Object.keys(TAB_LABEL) as Tab[]).map((tab) => ({
          icon: TAB_ICON[tab],
          label: TAB_LABEL[tab](),
          note: here.name,
          href: `/projects/${here.slug}?tab=${tab}`,
        }))
      : [];
    return [
      ...tabs,
      ...pages,
      { icon: 'i-plus' as const, label: m.projects_new(), note: '', href: '/projects/new' },
      ...projects.map((p) => ({
        icon: 'i-folder' as const,
        label: p.name,
        note: m.find_project(),
        href: `/projects/${p.slug}`,
      })),
      ...cards.map((card) => ({
        icon: 'i-list' as const,
        label: `${card.number ? `${card.number} ` : ''}${card.title}`,
        note: card.project.name,
        href: card.path,
      })),
    ];
  }, [pages, projects, slug, cards]);
  const words = flat(text).split(/\s+/).filter(Boolean);
  const hits = places
    .filter(({ label, note }) => words.every((word) => flat(`${label} ${note}`).includes(word)))
    .slice(0, MOST);
  const current = Math.min(at, Math.max(hits.length - 1, 0));

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === 'Tab') {
      // One field and its list: the keyboard stays in the search.
      event.preventDefault();
    } else if (event.key === 'Enter' && hits[current]) {
      event.preventDefault();
      window.location.href = hits[current].href;
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && hits.length) {
      event.preventDefault();
      const next = (current + (event.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
      setAt(next);
      list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
    }
  }

  return (
    <div
      className="pal"
      onKeyDown={onKey}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={m.find_label()}>
        <input
          ref={field}
          role="combobox"
          aria-expanded="true"
          aria-controls="pal-list"
          aria-activedescendant={hits.length ? `pal-${current}` : undefined}
          aria-label={m.find_label()}
          placeholder={m.find_placeholder()}
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setAt(0);
          }}
        />
        {hits.length ? (
          <ul id="pal-list" role="listbox" ref={list} aria-label={m.find_label()}>
            {hits.map((hit, i) => (
              <li
                key={`${hit.href}-${hit.label}`}
                id={`pal-${i}`}
                role="option"
                aria-selected={i === current}
              >
                <a href={hit.href} tabIndex={-1} className={i === current ? 'on' : undefined}>
                  <Icon name={hit.icon} />
                  <span>{hit.label}</span>
                  <small>{hit.note}</small>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status">{m.find_none()}</p>
        )}
      </div>
    </div>
  );
}
