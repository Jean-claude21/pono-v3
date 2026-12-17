# Adapters

One package per provider: `packages/adapters/<provider>/`, named `@pono/adapter-<provider>`. Each
implements a port declared by a feature (`features/<name>/ports.ts`) and ships the shared contract
suite from `@pono/testing`, played against a fake and against the real service.

Rules: an adapter imports no feature; it is wired only in `apps/server/src/main.ts`. This is the
only place where provider names may appear.
