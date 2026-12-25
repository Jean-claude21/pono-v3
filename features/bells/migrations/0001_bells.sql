-- What may wake Pono on a project (spec 049). No row: both are listened to.
create table wake_sources (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  issues boolean not null default true,
  remarks boolean not null default true,
  updated_at timestamptz not null default now()
);
create index wake_sources_account on wake_sources (account_id);

-- An address any tool can call, and what the person wants done then. Its id is what the address
-- proves: replacing the address gives the bell another id.
create table bells (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  ask text not null default '' check (char_length(ask) <= 500),
  level text not null check (level in ('note', 'signal', 'propose', 'build')),
  paused boolean not null default false,
  rang_at timestamptz,
  created_at timestamptz not null default now()
);
create index bells_project on bells (project_id, created_at);
create index bells_account on bells (account_id);

-- What came, once per thing however often it comes, and what Pono did of it.
create table arrivals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  source text not null check (source in ('issue', 'remark', 'bell')),
  bell_id uuid references bells (id) on delete set null on update cascade,
  fingerprint text not null,
  title text not null,
  detail text,
  url text,
  -- The login at the code host, for an issue or a remark.
  author text,
  count integer not null default 1,
  -- waiting: a card as soon as there is room.
  outcome text not null check (outcome in ('noted', 'told', 'card', 'agent', 'waiting')),
  reason text not null,
  spec_id uuid references specs (id) on delete set null,
  seen_at timestamptz,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  -- Since when it is in this outcome.
  since timestamptz not null default now(),
  unique (project_id, fingerprint)
);
create index arrivals_project on arrivals (project_id, last_at desc);
create index arrivals_account on arrivals (account_id);
create index arrivals_bell on arrivals (bell_id);
create index arrivals_spec on arrivals (spec_id);

alter table wake_sources enable row level security;
alter table wake_sources force row level security;
alter table bells enable row level security;
alter table bells force row level security;
alter table arrivals enable row level security;
alter table arrivals force row level security;
create policy wake_sources_own on wake_sources for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy bells_own on bells for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy arrivals_own on arrivals for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
