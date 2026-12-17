import type { ReactNode } from 'react';
import { Icon } from '@pono/design';
import * as m from '@/paraglide/messages.js';
import { Preferences } from './Preferences.tsx';

/** Nettio's window: the side navigation, then the page as one inset panel (D-010). */
export function Shell({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <div className="win">
      <aside className="side">
        <div className="side-top" />
        <a className="side-head" href="/">
          {m.meta_title()}
        </a>
        <nav className="nav" aria-label={m.nav_label()}>
          <a className="ni on" href="/" aria-current="page">
            <Icon name="i-list" />
            {m.nav_home()}
          </a>
        </nav>
      </aside>
      <div className="frame">
        <div className="tabs">
          <a className="brand-phone" href="/">
            {m.meta_title()}
          </a>
        </div>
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
