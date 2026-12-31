# @pono/specs

The unit of Pono's pipe: a **spec** is one branch and one pull request. It follows one path
(proposed → validated → in progress → to review → on staging, or abandoned), and only the person's
word moves it through the gates: « yes » or « change » to a proposed spec (it starts with the remark),
« yes » or « change » to a spec to review. Validated specs wait in a queue and start one after the other, on events only.

- `domain.ts`: states, gates, what each answer does, the request schemas.
- `application.ts`: propose, decide, put first, the queue, and what happens when a work ends or a
  pull request closes.
- `passes.ts`, `domain-passes.ts`: the quality loop (070). What the checks leave open goes back to
  the agent while it gets better: five corrections at most, or two passes that bring nothing.
- `ports.ts`: what a spec needs from the works (wired to `@pono/work` in `apps/server/src/main.ts`).
- `server.ts`: the console's routes; the connector (011) calls the same use cases.

Decisions are kept as given (append-only). Decision: D-019.
