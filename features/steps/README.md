# @pono/steps

The checks a spec goes through between its build and the person's decision (spec 050, D-078).

- A step is a file of `catalog/`: its id, how it runs, its level by default and, for a session, what
  it reads and its brief. The order is the order of the names.
  - `pipeline`: the project's tests at the code host.
  - `captures`: the separate verifier judges the criteria from captures (`@pono/work`).
  - `load`: visitors at once on the test release (`@pono/load`), after the person's « yes ».
  - `session`: a separate session reads what the step needs (`changes`, `dependencies`, `project`) and answers a list of findings.
- A level: `off` (it does not run), `warn` (it runs, nothing stops), `block` (a failure goes back to
  the agent first). None ever stops the person.
- `models.yaml`: the levels by kind of project. A new project takes the one of its method.

The levels live in Pono, never in the repository: the agent writes there and could turn its own
checks off. `@pono/specs` runs the steps; it asks this feature for the levels, the brief and what an
answer means. To add a session step: one file in `catalog/`, its line in the models, its label.
