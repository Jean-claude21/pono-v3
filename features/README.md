# Features

One folder per need of the person, named for that need (`releases`, not `release-service`). Each
folder is a package `@pono/<name>` whose only entry point is `index.ts`.

```
features/<name>/
  README.md        what it does and its rules (under 40 lines)
  package.json     "name": "@pono/<name>", "exports": { ".": "./index.ts" }
  index.ts         its only door
  domain.ts        pure rules: imports only neighbouring domain files, zod and @pono/contracts
  application.ts   use cases (when needed)
  ports.ts         what it needs from outside (when needed)
  server.ts        HTTP routes and MCP tools (when needed)
  events.ts        what it publishes (when needed)
  ui/              its screens (when needed)
  *.test.ts        proofs of its behaviour
```

`pnpm check:architecture` enforces these rules; see `docs/ARCHITECTURE.md`.
