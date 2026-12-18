# @pono/monitoring

Pono's health and errors, the people's minutes, and what Pono's resources cost.

- Errors are kept grouped by kind and code, with a cleaned sample (no token, no address parameters).
- Health is checked when the administrator looks, never on a timer.
- Costs (sandbox host spend per project, database consumption) are shown to the administrator only;
  a person sees the minutes their agent worked, never an amount.

Decision: D-023.
