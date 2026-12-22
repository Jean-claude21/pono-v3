-- Spec 038: several specs open at once, one agent at a time.
alter table specs
  -- Needs nothing from the specs still open: it does not wait for them.
  add column independent boolean not null default false,
  -- What the agent is asked as soon as it is free (the person's change, a merge of staging).
  add column ask text,
  -- A separate session still to run once the agent is free.
  add column due text check (due in ('verify', 'review')),
  -- The agent brings what reached staging meanwhile into the branch.
  add column catching_up boolean not null default false;
