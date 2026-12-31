import type { ReactNode } from 'react';
import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import { IconSprite, THEME_BOOT_SCRIPT } from '@pono/design';
import ponoCss from '@pono/design/pono.css?url';
import shellCss from '@pono/design/pono-shell.css?url';
import frameCss from '@pono/design/pono-frame.css?url';
import blocksCss from '@pono/design/pono-blocks.css?url';
import goalCss from '@pono/design/pono-goal.css?url';
import workCss from '@pono/design/pono-work.css?url';
import startCss from '@pono/design/pono-start.css?url';
import * as m from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { Broken } from '@/shell/Broken.tsx';
import { Entry } from '@/shell/Entry.tsx';
import { loadMenu } from '@/shell/menu.ts';
import { VIEW_BOOT_SCRIPT } from '@/shell/view.ts';
import { zone, ZONE_BOOT_SCRIPT } from '@/shell/zone.ts';
import { getViewer } from '@/account/viewer.ts';

export const Route = createRootRoute({
  // Who is there, once per navigation; screens decide where to send a visitor.
  beforeLoad: async () => ({ viewer: await getViewer() }),
  // The menu's projects, on every page; read again after each of the person's acts.
  loader: ({ context }) => (context.viewer ? loadMenu() : []),
  staleTime: 30_000,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: m.meta_title() },
      { name: 'description', content: m.meta_description() },
    ],
    links: [
      {
        rel: 'preload',
        href: '/fonts/geist-latin-wght-normal.woff2',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      { rel: 'stylesheet', href: ponoCss },
      { rel: 'stylesheet', href: shellCss },
      { rel: 'stylesheet', href: frameCss },
      { rel: 'stylesheet', href: blocksCss },
      { rel: 'stylesheet', href: workCss },
      { rel: 'stylesheet', href: goalCss },
      { rel: 'stylesheet', href: startCss },
      { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
    ],
  }),
  component: () => (
    <Document>
      <Outlet />
    </Document>
  ),
  notFoundComponent: Missing,
  errorComponent: () => (
    <Document>
      <Broken />
    </Document>
  ),
});

/** An address that leads nowhere, or to something the person may no longer see: never say which. */
function Missing() {
  return (
    <Entry>
      <div>
        <h1>{m.missing_title()}</h1>
        <p>{m.missing_text()}</p>
      </div>
      <a className="btn" href="/">
        {m.missing_home()}
      </a>
    </Entry>
  );
}

function Document({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // The theme is set before paint by the boot script, so the server markup cannot know it.
    <html lang={getLocale()} data-zone={zone()} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: VIEW_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: ZONE_BOOT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        <IconSprite />
        {children}
        <Scripts />
      </body>
    </html>
  );
}
