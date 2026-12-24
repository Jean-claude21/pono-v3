# audience — count the visits, without a cookie

Once online, the application tells the person's own audience tool (Umami or PostHog) which pages are
seen; Pono shows the figures. A project started from Pono's application already has these files; an
older one copies them.

- `src/platform/visits.ts`: what is told by the browser, page after page, without a library.
- `src/routes/api/visits.ts`: where to tell it, given by the server; nothing without `VISITS_TO`.

## Copy

`files/` into the project, then in `src/router.tsx`: keep the router in a constant, call
`countVisits(router)` and return it.

The privacy page says it by itself when `src/features/legal/audience.ts` exists. An older project adds it:
who receives the visits (`visitsTo`), what goes (page, origin, language, screen, browser, IP address), no
cookie, nothing for a browser that asks not to be followed. Facts only, never invented.

A strict `connect-src` must allow the host of `VISITS_TO`.

## Another stack

Keep the file name `src/platform/visits.ts`: Pono looks for it. `VISITS_TO` reads
`umami <address> <website>` or `posthog <address> <key> <site>`; send what `visitTo` builds.

## Given at the release

Pono gives `VISITS_TO` to the live site only, when the person chose an audience tool. Without it (in the
sandbox, on the test release) nothing is sent: a trial is not a visitor.

## Never

- Never set a cookie or keep anything in the browser to count visits.
- Never send a parameter of an address, a title, an account or what a person typed.
- Never count a person whose browser asks not to be followed, nor a driven browser (captures, robots).
