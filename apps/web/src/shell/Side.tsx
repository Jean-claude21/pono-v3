import { useEffect, useState } from 'react';
import { Icon, type IconName } from '@pono/design';
import type { MeResponse } from '@pono/contracts';
import { postJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { STATE_LABEL } from '@/projects/labels.ts';
import { Logo } from './Logo.tsx';
import type { MenuProject } from './menu.ts';
import { Tile } from './Tile.tsx';
import { sideNow, toggleSide } from './view.ts';

export interface NavItem {
  to: string;
  label: () => string;
  /** On the phone's bar, where the entries share the width. */
  short?: () => string;
  icon: IconName;
  admin?: boolean;
}

export const NAV: NavItem[] = [
  { to: '/', label: m.nav_home, icon: 'i-home' },
  { to: '/projects', label: m.nav_projects, icon: 'i-folder' },
  { to: '/connections', label: m.nav_connections, icon: 'i-plug' },
  { to: '/skills', label: m.nav_skills, icon: 'i-spark' },
  { to: '/admin', label: m.nav_admin, short: m.nav_admin_short, icon: 'i-shield', admin: true },
];

export async function signOut() {
  await postJson('/auth/sign-out').catch(() => null);
  window.location.href = '/sign-in';
}

/** The menu: the pages, the person's projects with what waits in each, then the account (071). */
export function Side({
  items,
  current,
  projects,
  slug,
  viewer,
}: Readonly<{
  items: NavItem[];
  current: string;
  projects: readonly MenuProject[];
  slug?: string;
  viewer: MeResponse;
}>) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    setOpen(sideNow() === 'open');
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== 'b') return;
      event.preventDefault();
      setOpen(toggleSide() === 'open');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const waits = projects.reduce((sum, p) => sum + p.waits, 0);
  const link = (item: NavItem) => {
    const count = item.to === '/' ? waits : 0;
    return (
      <a
        key={item.to}
        className={item.to === current && !slug ? 'ni on' : 'ni'}
        href={item.to}
        title={item.label()}
        aria-label={
          count ? m.nav_waits({ label: item.label(), count: String(count) }) : item.label()
        }
        aria-current={item.to === current && !slug ? 'page' : undefined}
      >
        <Icon name={item.icon} />
        <span className="nl">{item.label()}</span>
        {count ? <span className="cnt">{count}</span> : null}
      </a>
    );
  };
  return (
    <aside className="side">
      <div className="side-bar">
        <a className="side-head" href="/" aria-label={m.entry_home()}>
          <Logo />
          <span>{m.meta_title()}</span>
        </a>
        <button
          type="button"
          className="ib side-tog"
          aria-controls="side-menu"
          aria-expanded={open}
          aria-label={open ? m.side_shut() : m.side_open()}
          title={m.side_hint()}
          onClick={() => setOpen(toggleSide() === 'open')}
        >
          <Icon name="i-side" />
        </button>
      </div>
      <div className="side-scroll" id="side-menu">
        <nav className="nav" aria-label={m.nav_label()}>
          {items.filter((item) => !item.admin).map(link)}
        </nav>
        {projects.length ? (
          <>
            <h2 className="side-sec">{m.side_projects()}</h2>
            <nav className="nav" aria-label={m.side_projects()}>
              {projects.map((project) => {
                const [tone, said] = project.waits
                  ? ['wait', m.projects_to_decide({ count: String(project.waits) })]
                  : project.state === 'ready'
                    ? ['', '']
                    : [project.state === 'failed' ? 'bad' : 'run', STATE_LABEL[project.state]()];
                return (
                  <a
                    key={project.slug}
                    className={project.slug === slug ? 'ni on' : 'ni'}
                    href={`/projects/${project.slug}`}
                    title={said ? `${project.name}, ${said}` : project.name}
                    aria-label={said ? `${project.name}, ${said}` : project.name}
                    aria-current={project.slug === slug ? 'page' : undefined}
                  >
                    <Tile slug={project.slug} name={project.name} size="s" />
                    <span className="nl">{project.name}</span>
                    {tone ? <i className={`dt ${tone}`} aria-hidden="true" /> : null}
                  </a>
                );
              })}
            </nav>
          </>
        ) : null}
      </div>
      <nav className="nav side-end" aria-label={m.side_you()}>
        {items.filter((item) => item.admin).map(link)}
        <a
          className={current === '/account' ? 'ni on' : 'ni'}
          href="/account"
          title={m.account_title()}
          aria-label={`${m.account_title()}, ${viewer.login}`}
          aria-current={current === '/account' ? 'page' : undefined}
        >
          <span className="ini" aria-hidden="true">
            {viewer.login.slice(0, 1).toUpperCase()}
          </span>
          <span className="nl">{viewer.login}</span>
        </a>
        <button
          type="button"
          className="ni"
          title={m.sign_out()}
          aria-label={m.sign_out()}
          onClick={() => void signOut()}
        >
          <Icon name="i-arrow" />
          <span className="nl">{m.sign_out()}</span>
        </button>
      </nav>
    </aside>
  );
}
