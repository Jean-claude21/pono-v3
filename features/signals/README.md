# @pono/signals

What breaks in the application online, and the repair it becomes (spec 028, D-059).

- Three signals: an **error** the application tells, a site that is **down**, red **checks** on the
  shared branches. The same fault is one line with a count, whatever the numbers in it.
- The live site alone gets `PONO_SIGNALS_URL` and `PONO_SIGNALS_TOKEN`. The pass is a value sealed by the
  vault for this project: checking it reads no database, and a site taken down is not listened to.
- `open` → `fixing` (a spec exists) → `fixed` (that spec is online), or `ignored`. A repaired fault that comes
  back is opened again and says so. Going back to a version without the repair makes it `fixing` again.
- The level (autonomy settings, `production`): tell, propose (default), or build in a work window. Three
  repairs open at most. A site that is down is told, never repaired without the person's word: going back is
  often the better answer.
- What the application said is cleaned (`clean`), short, quoted as data in the spec, and forgotten thirty days
  after it was last met.
- Repeats are counted in memory and written once an hour; `look` opens the live sites at the hour and
  writes nothing when they answer. Nothing polls.
- **Packages** (spec 075, `packages.ts`): once a day per live site, its `package-lock.json` against the public
  alerts. A grave flaw is a signal of its own; light flaws, old and abandoned packages are one `old` signal a
  month, which holds nothing back. What could not be read is never said up to date.
