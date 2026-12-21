import type { ReactNode } from 'react';
import { Icon, type IconName } from '@pono/design';
import type { MeResponse } from '@pono/contracts';
import { postJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { Preferences } from './Preferences.tsx';

interface NavItem {
  to: string;
  label: () => string;
  icon: IconName;
  admin?: boolean;
}

const NAV: NavItem[] = [
  { to: '/', label: m.nav_home, icon: 'i-list' },
  { to: '/projects', label: m.nav_projects, icon: 'i-box' },
  { to: '/agents', label: m.nav_agents, icon: 'i-plug' },
  { to: '/admin', label: m.nav_admin, icon: 'i-shield', admin: true },
];

/** Nettio's window: the side navigation (a bottom bar on a phone), then the page as one inset panel (D-010). */
export function Shell({
  title,
  current,
  viewer,
  children,
}: Readonly<{ title: string; current: string; viewer: MeResponse; children: ReactNode }>) {
  const items = NAV.filter((item) => !item.admin || viewer.role === 'admin');

  async function signOut() {
    await postJson('/auth/sign-out').catch(() => null);
    window.location.href = '/sign-in';
  }

  return (
    <div className="win">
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
          <button type="button" className="btn ghost" onClick={signOut}>
            {m.sign_out()}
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
              aria-current={item.to === current ? 'page' : undefined}
            >
              <Icon name={item.icon} />
              {item.label()}
            </a>
          ))}
          <button type="button" onClick={signOut}>
            <Icon name="i-arrow" />
            {m.sign_out()}
          </button>
        </nav>
        <div className="cards">
          <main className="panel">
            <header className="vh">
              <h1>{title}</h1>
              <span className="sp" />
              <Preferences />
            </header>
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
