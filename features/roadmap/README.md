# @pono/roadmap

The project's roadmap (spec 016): `.pono/plan.yaml` read on `staging` (else `main`), joined to Pono's
specs by number, and given in five readings (phases, board, calendar, milestones, text).

- `roadmapOf` — the roadmap for the project's owner; the plan's problems when it is wrong.
- `makeCalendar` — a calendar address for the person's agenda; only the token's hash is kept.
- `calendarOf` — the `.ics` behind an address; read when an agenda asks, never on a timer.

Pono never writes the plan: it changes by the assistant and a pull request (spec 014).
The model itself (phases, columns, decision, events, the `.ics` text) lives in `@pono/plan`.
