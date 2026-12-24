import { useEffect, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from '@pono/design';
import type { MeResponse } from '@pono/contracts';
import { postJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { Preferences } from './Preferences.tsx';
import { PageTabs, type PageTabsProps } from './Tabs.tsx';

interface NavItem {
  to: string;
  label: () => string;
  /** On the phone's bar, where six entries share the width. */
  short?: () => string;
  icon: IconName;
  admin?: boolean;
}

const NAV: NavItem[] = [
  { to: '/', label: m.nav_home, icon: 'i-list' },
  { to: '/projects', label: m.nav_projects, icon: 'i-box' },
  { to: '/connections', label: m.nav_connections, icon: 'i-plug' },
  { to: '/skills', label: m.nav_skills, icon: 'i-spark' },
  { to: '/admin', label: m.nav_admin, short: m.nav_admin_short, icon: 'i-shield', admin: true },
];

/** Nettio's window: the side navigation (a bottom bar on a phone), then the page as one inset panel (D-010). */
export function Shell({
  title,
  current,
  viewer,
  crumb,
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
  state?: ReactNode;
  actions?: ReactNode;
  tabs?: PageTabsProps;
  /** On a phone, the decision stays above the bottom navigation (spec 038b). */
  stick?: ReactNode;
  /** The page holds columns that scroll by themselves (spec 053). */
  full?: boolean;
  children: ReactNode;
}>) {
  const items = NAV.filter((item) => !item.admin || viewer.role === 'admin');

  // Another tab starts at its top.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Never returned: newer browsers answer with a promise, which is not a clean-up.
    page.current?.scrollTo(0, 0);
  }, [tabs?.current]);

  async function signOut() {
    await postJson('/auth/sign-out').catch(() => null);
    window.location.href = '/sign-in';
  }

  return (
    <div
      className={['win', stick && 'has-stick', current === '/account' && 'has-theme']
        .filter(Boolean)
        .join(' ')}
    >
      <aside className="side">
        <div className="side-top" />
        <a className="side-head" href="/">
          {m.meta_title()}
        </a>
        <nav className="nav" aria-label={m.nav_label()}>
          {items.map((item) => (
            <a
              key={item.to}
              className={item.to === current ? 'ni on' : 'ni'}
              href={item.to}
              aria-current={item.to === current ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              {item.label()}
            </a>
          ))}
        </nav>
        <div className="side-foot">
          <a
            className="side-acct"
            href="/account"
            aria-current={current === '/account' ? 'page' : undefined}
            title={m.account_title()}
          >
            <span className="ini" aria-hidden="true">
              {viewer.login.slice(0, 1).toUpperCase()}
            </span>
            <b>{viewer.login}</b>
          </a>
          <button
            type="button"
            className="btn ghost side-out"
            title={m.sign_out()}
            onClick={signOut}
          >
            <Icon name="i-arrow" />
            <span>{m.sign_out()}</span>
          </button>
        </div>
      </aside>
      <div className="frame">
        <div className="tabs">
          <a className="brand-phone" href="/">
            {m.meta_title()}
          </a>
          <a
            className="acct-phone"
            href="/account"
            aria-label={m.account_title()}
            aria-current={current === '/account' ? 'page' : undefined}
          >
            {viewer.login.slice(0, 1).toUpperCase()}
          </a>
        </div>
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
          <button type="button" onClick={signOut} aria-label={m.sign_out()}>
            <Icon name="i-arrow" />
            {m.sign_out_short()}
          </button>
        </nav>
        <div className="cards">
          <main className="panel">
            <header className="vh">
              <div className="crumb">
                {crumb ? (
                  <>
                    <a href={crumb.href}>{crumb.label}</a>
                    <span aria-hidden="true">/</span>
                  </>
                ) : null}
                <h1>{title}</h1>
              </div>
              {state}
              <span className="sp" />
              {actions}
              <Preferences />
            </header>
            {tabs ? <PageTabs {...tabs} /> : null}
            <div className={full ? 'pg full' : 'pg'} ref={page}>
              {children}
            </div>
          </main>
        </div>
      </div>
      {stick ? <div className="stick">{stick}</div> : null}
    </div>
  );
}
