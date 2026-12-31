# visits

How many visits began, hour by hour, without a cookie or anything kept about a person.

- `browser.ts`: tells one arrival, once per load, unless the person asks not to be followed.
- `domain.ts`: what counts as an arrival, and what is a robot.
- `store.ts`: one total per hour.
- `figures.ts`: the figure `visits`, and `perVisit` for the rates.
