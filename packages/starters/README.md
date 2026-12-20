# @pono/starters

What a new Pono application starts from (spec 023, D-037), as data:

- `catalog/app/`: the starter, a TanStack Start application in Pono's shape, in French and
  English, with legal pages built only from facts the person gave. `gitignore.txt` becomes
  `.gitignore`; `AGENTS.part.md` is added to the project's `AGENTS.md`; `{{name}}` and `{{idea}}`
  in `src/site.ts` are filled at creation. `package-lock.json` fixes every version: change it with
  `npm install` in a copy when a dependency changes.
- `catalog/features/<id>/`: ready features (`README.md` + `files/` to copy), put in the sandbox
  under `~/.pono/features/` for the agent.

`starters.test.ts` installs the starter with and without every ready feature, then runs its tests,
its types and its build: a change here is proven like a change to the application itself.
