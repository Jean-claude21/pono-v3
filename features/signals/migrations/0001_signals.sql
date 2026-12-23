-- What broke in the application online (spec 028): one line per fault, however often it comes.
create table signals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  kind text not null check (kind in ('error', 'down', 'checks')),
  -- The same fault gives the same one: numbers and identifiers are left out.
  fingerprint text not null,
  message text not null,
  detail text,
  path text,
  count integer not null default 1,
  state text not null default 'open' check (state in ('open', 'fixing', 'fixed', 'ignored')),
  -- It came back after its repair was online.
  returned boolean not null default false,
  spec_id uuid references specs (id) on delete set null,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  -- Since when it waits for the person, or since when it is repaired.
  since timestamptz not null default now(),
  unique (project_id, fingerprint)
);
create index signals_account on signals (account_id);
create index signals_spec on signals (spec_id);

-- The spec that adds the reporting to a project made before it.
create table signal_setups (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  spec_id uuid references specs (id) on delete set null
);
create index signal_setups_account on signal_setups (account_id);

alter table signals enable row level security;
alter table signals force row level security;
alter table signal_setups enable row level security;
alter table signal_setups force row level security;
create policy signals_own on signals for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy signal_setups_own on signal_setups for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
