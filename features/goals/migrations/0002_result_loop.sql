-- The result loop (spec 074): what must not get worse, how much traffic it takes to conclude, a verdict per
-- change, and the person's choice to keep it or take it back.
alter table goals
  add column guards jsonb not null default '[]',
  -- { measure, value }: under this much over the period, nothing is concluded.
  add column least jsonb;
alter table goals drop constraint goals_written_in_check;
alter table goals add constraint goals_written_in_check
  check (written_in in ('console', 'assistant', 'pono'));

alter table goal_attempts
  -- Measured over 30 days: the first period had too few visits.
  add column long boolean not null default false,
  add column verdict text check (verdict in ('better', 'same', 'worse', 'small')),
  -- The guard that got worse once it was online: { measure, says, before, now, at }.
  add column guard jsonb,
  -- The guards already broken without it: measure -> figure. They accuse nothing unless they get worse.
  add column known jsonb not null default '{}',
  add column choice text check (choice in ('kept', 'undone')),
  add column undo_spec_id uuid references specs (id) on delete set null,
  -- The version before was served again at once.
  add column went_back boolean not null default false;

-- A told project starts its goal once, even when the person removes that goal later.
create table goal_starts (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index goal_starts_account on goal_starts (account_id);
alter table goal_starts enable row level security;
alter table goal_starts force row level security;
create policy goal_starts_own on goal_starts for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
