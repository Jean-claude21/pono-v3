# errors — tell Pono what breaks online

Once online, the application tells Pono the errors people meet; Pono groups them and proposes the
repair. A project started from Pono's application already has these files; an older one copies them.

- `src/platform/errors.ts`: what is told, once per fault in ten minutes, and to whom.
- `src/start.ts`: the errors of the server (routes and server functions).
- `src/platform/browser-errors.ts`, `src/routes/api/errors.ts`: the errors of the browser.
- `src/platform/Broken.tsx`: the page people see instead of a page that broke, in two languages.

## Copy

`files/` into the project, then in `src/router.tsx`: call `watchBrowser()` first in `getRouter`, and
give `createRouter` the options `defaultErrorComponent: Broken` and `defaultOnCatch: tellFromBrowser`.

A project that already has a `src/start.ts` keeps it: add `watched` to its `requestMiddleware`, and
keep `createCsrfMiddleware`, which the framework no longer adds by itself.

## Another stack

Keep the file name `src/platform/errors.ts`: Pono looks for it. It posts
`{ message, stack, path }` as JSON to `PONO_SIGNALS_URL`, with `Authorization: Bearer` and
`PONO_SIGNALS_TOKEN`.

## Given at the release

Pono gives `PONO_SIGNALS_URL` and `PONO_SIGNALS_TOKEN` to the live site only. Without them (in the
sandbox, on the test release) nothing is sent and the application works the same.

## Never

- Never send what a person typed, an e-mail address or a parameter of an address.
- Never give the pass to the browser: it speaks to `/api/errors`, on the same site.
- Never hide an error to make a signal stop: repair its cause.
