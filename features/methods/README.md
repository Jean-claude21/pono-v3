# methods

How a kind of project is framed and built, written as data (spec 015, D-027).

- A method is a YAML file checked by `MethodFile` (`@pono/contracts`): `id`, `label`, `when`,
  `questions` (five at most), `phases` (the workflow: title, exit, first specs) and
  `requirements` (extra rules for the agent). Unknown fields are kept for later sections.
- Pono's base methods are the files of `base/` (their order is the order of their names). No
  question or phase lives in code: the engine only reads files and the person's library.
- A person keeps their own methods (`methods` table, RLS): checked before being kept, the same id
  replaces theirs, a base method's id is refused.
- A method only adds: it holds none of Pono's guards (CI, secrets, the person's « yes »).
- At a project's creation the chosen method is copied to `.pono/method.yaml` (`projects`).
- Pono never runs a script from a method; scripts live in the project and run in its CI or sandbox.
