-- The last figures read at the person's audience tool (spec 041): one line per project, an hour old at most.
create table measure_readings (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- The account and the site they were read at.
  source text not null,
  -- By number of days: {"7": {now, before, tops}, "30": …}; null when nothing was ever read.
  figures jsonb,
  read_at timestamptz,
  tried_at timestamptz not null,
  -- Why the last try failed, as a tool's code.
  problem text
);
create index measure_readings_account on measure_readings (account_id);

-- The spec that teaches an older application to tell its visits.
create table measure_setups (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  spec_id uuid references specs (id) on delete set null
);
create index measure_setups_account on measure_setups (account_id);

alter table measure_readings enable row level security;
alter table measure_readings force row level security;
alter table measure_setups enable row level security;
alter table measure_setups force row level security;
create policy measure_readings_own on measure_readings for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy measure_setups_own on measure_setups for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
