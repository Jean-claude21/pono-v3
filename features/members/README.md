# @pono/members

Several people on one project (spec 039, D-063). A project keeps one owner: their agent, their
accounts, their word. Someone else is a **reader** (specs, captures, verdicts, plan, site addresses)
or a **contributor** (the same, and proposes specs).

- `people.ts`: the owner's side. A link they send themselves (once, seven days, only its hash is
  kept), who is on the project, a role changed, someone removed. And the guest's: read the link, join.
- `shared.ts`: the member's side. `accessOf` reads the membership row first on every request, so
  removing someone closes the door at once. It then picks what a member may see, field by field:
  nothing is hidden by the screen alone.
- `server.ts`: `/v1/projects/:slug/people…` (owner), `/v1/invites/:token…`, `/v1/shared…` (member).
  The owner's routes never know a member: they answer « not found ».
- `help.ts` (spec 040, D-064): the owner asks who runs Pono for help and opens the project to them, to
  read, for one to seven days. The same `accessOf` lets them in; every page they open is written in the
  journal and shown to the owner; works' threads are cleaned; an answer is all they write.
- `domain.ts`: roles, limits, what a proposal may hold.

A member's proposal always waits for the owner's « yes », whatever the project's autonomy, because it
spends the owner's agent. Five may wait at once per person.
