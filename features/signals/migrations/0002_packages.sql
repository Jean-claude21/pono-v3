-- The packages of an application online, read once a day (spec 075).
alter table signals drop constraint signals_kind_check;
alter table signals add constraint signals_kind_check
  check (kind in ('error', 'down', 'checks', 'package', 'old'));

create table package_checks (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- False without a lock file Pono can read: said, never taken for « up to date ».
  followed boolean not null,
  total integer not null,
  flaws integer not null,
  first_at timestamptz not null,
  looked_at timestamptz not null,
  -- The last lot of old versions; one a month at most.
  lot_at timestamptz
);
create index package_checks_account on package_checks (account_id);
alter table package_checks enable row level security;
alter table package_checks force row level security;
create policy package_checks_own on package_checks for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
