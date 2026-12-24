# @pono/measures

What the figures of a project say, whoever gives them (spec 041, D-065).

- A **measure is data** (`Measure` in the contracts): key, name in both languages, unit, which way is good.
  The audience tool of the project and each source given by `main.ts` declare theirs; the screen, the chat and
  this feature name none. Adding one is adding a line where it is declared.
- Always **two periods**: the last 7 or 30 days, and as many before.
- **Read when somebody looks**, kept an hour (`measure_readings`): both periods at once, so that a project is
  read once an hour at most. No task reads anything.
- A tool that does not answer says so, with its reason, beside its last figures and their hour. No figure is
  `null`, never zero. After a failure, or while no visit has
  arrived yet, the person may ask again.
- Figures belong to one site of one account (`source`): another choice forgets them.
- A project made before the application could tell its visits gets a spec that teaches it (`askSetup`).
