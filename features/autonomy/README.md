# @pono/autonomy

How far Pono goes without the person on a project (spec 035, D-049).

- `level` of the plan loop: `signal` (the review only), `propose` (the next spec waits for « yes »),
  `build` (it is built in a window, then waits for « yes » to reach staging). No level merges.
- `windows`: the autonomous work windows, any days and full hours, in the person's time zone. Pono
  never names them.
- `weeklyMinutes`: what Pono may work by itself over seven days; null for no budget.
- `fallback`: whether the other connected agent may take over at a usage limit (037).

The settings live in Pono, never in the repository: the agent writes there and could widen its own
autonomy. The project's method can only tighten (`review.next: signal`).
`@pono/specs` asks `autonomyRules` before it starts anything by itself; there is no polling.
