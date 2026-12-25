# @pono/load

How many visitors at once the test release of a project holds (spec 051, D-079).

- Visitors open the pages one after the other, a second apart: 5, then 10, 25, 50, 100 at once, a few
  seconds each. It stops at the first number the application does not hold.
- « Holds »: 1 % of errors at most, and 95 pages in 100 in under two seconds.
- Only the address of the test release Pono made, only pages a visitor without an account reaches
  from the home page, only reading. Never the release everyone sees: this feature does not know it.
- One trial per project, two in all at the same time.

The level of the step `load` (`@pono/steps`) says when it starts by itself: `off`, only when the
person asks; `warn`, at each new test release; `block`, the same, and Pono proposes the repair when
the number the person wants is not held. The end of a trial is told from memory, never by asking the
database again and again.
