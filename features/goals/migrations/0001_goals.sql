-- A figure to reach, one spec at a time (spec 043). It stops when reached, out of tries, or past its day.
create table goals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- « source:key » of a measure, and how it named itself when the goal was written.
  measure text not null,
  named jsonb not null,
  target double precision not null,
  days integer not null check (days in (7, 30)),
  tries integer not null check (tries between 1 and 10),
  -- The last day it may run, that day included.
  until date not null,
  ask text not null default '',
  level text not null check (level in ('signal', 'propose', 'build')),
  lang text not null check (lang in ('fr', 'en')),
  written_in text not null check (written_in in ('console', 'assistant')),
  start_value double precision,
  read_at timestamptz,
  now_value double precision,
  -- The next spec could not be proposed: why, and since when.
  failure text,
  failed_at timestamptz,
  outcome text check (outcome in ('reached', 'tries', 'date', 'stopped')),
  ended_at timestamptz,
  -- The person has seen its end, or its failure.
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  check ((outcome is null) = (ended_at is null))
);
-- Two goals at once, and no effect can be read any more.
create unique index goals_one_running on goals (project_id) where outcome is null;
create index goals_account on goals (account_id);

create table goal_attempts (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references goals (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  spec_id uuid references specs (id) on delete set null,
  number integer not null,
  title text not null,
  -- The last figure before the spec came online, and the one a whole period after.
  before_value double precision,
  after_value double precision,
  after_at timestamptz,
  created_at timestamptz not null default now(),
  unique (goal_id, number)
);
create index goal_attempts_spec on goal_attempts (spec_id);
create index goal_attempts_account on goal_attempts (account_id);

alter table goals enable row level security;
alter table goals force row level security;
create policy goals_own on goals for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
alter table goal_attempts enable row level security;
alter table goal_attempts force row level security;
create policy goal_attempts_own on goal_attempts for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
