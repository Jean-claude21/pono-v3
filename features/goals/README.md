# @pono/goals

A figure to reach, one try at a time, with an end chosen before it starts (spec 043, D-068).

- **A goal is data**: a measure (`source:key`), a target, 7 or 30 days, what the person wishes or forbids, and how
  far Pono goes. The measure itself says whether more is better.
- **Two stops, always**: a number of tries and a last day. One goal runs at a time in a project.
- **A try is a spec** (`propose`, given by `main.ts`). It carries the target, the figure of the day and what the
  tries before gave.
- **The effect is read online**: a whole period after the spec went live (`onlineSince`, given by `main.ts`). Until
  then the goal waits, and says for what (`GOAL_WAITS`).
- **Before and after, never « thanks to »**: a figure that moves after a try does not prove the try did it.
- **Read once a day** with the loops, at a full hour. Without a running goal, no alarm.
- It never says « yes » and puts nothing online. It tells once when it ends; an end starts nothing.
- What the person does while a reading is under way goes first.
