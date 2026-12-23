# hosting — put the application online

What the hosts need to build and serve the application from its repository. A project started from
Pono's application already has these files; an older one copies them.

- `server.mjs`: serves the built application with Node, on `PORT` (`npm run serve`).
- `Dockerfile`, `.dockerignore`: the same as an image, for a server of the person's own.
- `netlify.toml`, `netlify/functions/server.mjs`: the same as one function.

## Copy

`files/` into the project, as it is, and add to the scripts of `package.json`:
`"serve": "node server.mjs"`. Then `npm run build && npm run serve` must answer on port 3000.

## Another stack

These files expect `npm run build` to write `dist/client` (files) and `dist/server/server.js`
(a default export with `fetch(request)`), as TanStack Start does. With another stack, keep the same
file names and change what they build and serve: Pono looks for `Dockerfile` or `netlify.toml`.

## Given at the release

Pono gives `DATABASE_URL`, the application's secrets, `APP_URL` (its public address) and `APP_STAGE`
(`staging` for the test release, which must answer `x-robots-tag: noindex`). Never write them in a
file, never print them in the build.

## Never

- No secret in the `Dockerfile`, in `netlify.toml` or in a file of `dist/client`.
- No migration at start-up: the database is reached by the first query that needs it.
