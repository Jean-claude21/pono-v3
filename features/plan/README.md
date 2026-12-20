# plan

The project's plan files, read by Pono and changed only by pull request (spec 014, D-026).

- Five files at the root of the project's repository: `brief.md`, `.pono/plan.yaml`,
  `DECISIONS.md`, `LEARNINGS.md`, `AGENTS.md`. Created at the project's start (`projects`).
- `.pono/plan.yaml` version 1 has a schema (`@pono/contracts`): phases in order, each with its
  specs (`todo`, `in_progress`, `waiting`, `done`, `abandoned`).
- `checkPlan` says each problem in one sentence (unreadable YAML with its line, missing field,
  unknown state, an id used twice). A broken plan never blocks anything: Pono reports it.
- `summarize` gives « phase n of m »: the first phase not finished, and its specs still to do.
- `AGENT_NOTE` is the method given to the agent: read the files first, keep them current in the
  same pull request as the code.
- Reading the repository is done by `work` (Pono's own git copy, on demand, never on a timer);
  this feature only reads texts.
