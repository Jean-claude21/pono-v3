import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLoaderData } from '@tanstack/react-router';
import { Icon } from '@pono/design';
import type { MeResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';
import { Logo } from './Logo.tsx';
import type { MenuProject } from './menu.ts';
import { Palette } from './Palette.tsx';
import { Preferences } from './Preferences.tsx';
import { NAV, Side, signOut } from './Side.tsx';
import { PageTabs, type PageTabsProps } from './Tabs.tsx';
import { hueOf, Tile } from './Tile.tsx';

/** The console's window: the menu (a bar at the bottom of a phone), the top bar, then the page (071). */
export function Shell({
  title,
  current,
  viewer,
  crumb,
  slug,
  head,
  state,
  actions,
  tabs,
  stick,
  full,
  children,
}: Readonly<{
  title: string;
  current: string;
  viewer: MeResponse;
  /** The page above this one. */
  crumb?: { label: string; href: string };
  /** The person's own project this page belongs to: the menu shows it, the page takes its colour. */
  slug?: string;
  /** The page is the project itself: its name stands large, above its tabs. */
  head?: boolean;
  state?: ReactNode;
  actions?: ReactNode;
  tabs?: PageTabsProps;
  /** On a phone, the decision stays above the bottom navigation (spec 038b). */
  stick?: ReactNode;
  /** The page holds columns that scroll by themselves (spec 053). */
  full?: boolean;
  children: ReactNode;
}>) {
  const projects = (useLoaderData({ from: '__root__' }) ?? []) as MenuProject[];
  const items = NAV.filter((item) => !item.admin || viewer.role === 'admin');
  const [finding, setFinding] = useState(false);
  const before = useRef<Element | null>(null);

  function find() {
    before.current = document.activeElement;
    setFinding(true);
  }
  function found() {
    setFinding(false);
    // Back where the person was.
    if (before.current instanceof HTMLElement && before.current.isConnected) before.current.focus();
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      if (!finding) find();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finding]);

  // Another tab starts at its top.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Never returned: newer browsers answer with a promise, which is not a clean-up.
    page.current?.scrollTo(0, 0);
  }, [tabs?.current]);

  return (
    <div className={stick ? 'win has-stick' : 'win'}>
      <Side
        items={items}
        current={current}
        projects={projects}
        viewer={viewer}
        {...(slug ? { slug } : {})}
      />
      <div className="frame">
        <nav className="bnav" aria-label={m.nav_label()}>
          {items.map((item) => (
            <a
              key={item.to}
              className={item.to === current ? 'on' : undefined}
              href={item.to}
              aria-label={item.short ? item.label() : undefined}
              aria-current={item.to === current ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              {(item.short ?? item.label)()}
            </a>
          ))}
          <button type="button" onClick={() => void signOut()} aria-label={m.sign_out()}>
            <Icon name="i-arrow" />
            {m.sign_out_short()}
          </button>
        </nav>
        <div className="cards">
          <main className={slug ? `panel ${hueOf(slug)}` : 'panel'}>
            <header className="vh">
              <a className="lg-a" href="/" aria-label={m.entry_home()}>
                <Logo />
              </a>
              <div className="crumb">
                {crumb ? (
                  <>
                    <a href={crumb.href}>
                      {(!head && projects.find((p) => p.slug === slug)?.name) || crumb.label}
                    </a>
                    <span aria-hidden="true">/</span>
                  </>
                ) : null}
                {head ? <span className="here">{title}</span> : <h1>{title}</h1>}
              </div>
              {head ? null : state}
              <span className="sp" />
              {head ? null : actions}
              <button type="button" className="find" aria-label={m.find_label()} onClick={find}>
                <Icon name="i-search" />
                <span>{m.find_label()}</span>
                <kbd>{m.find_keys()}</kbd>
              </button>
              <Preferences />
              <a
                className="acct-phone"
                href="/account"
                aria-label={m.account_title()}
                aria-current={current === '/account' ? 'page' : undefined}
              >
                {viewer.login.slice(0, 1).toUpperCase()}
              </a>
            </header>
            {head ? (
              <div className="pjh">
                {slug ? <Tile slug={slug} name={title} size="l" /> : null}
                <h1>{title}</h1>
                {state}
                <span className="sp" />
                {actions}
              </div>
            ) : null}
            {tabs ? <PageTabs {...tabs} /> : null}
            <div className={full ? 'pg full' : 'pg'} ref={page}>
              {children}
            </div>
          </main>
        </div>
      </div>
      {stick ? <div className="stick">{stick}</div> : null}
      {finding ? (
        <Palette
          pages={items.map((item) => ({
            icon: item.icon,
            label: item.label(),
            note: '',
            href: item.to,
          }))}
          projects={projects}
          onClose={found}
          {...(slug ? { slug } : {})}
        />
      ) : null}
    </div>
  );
}
