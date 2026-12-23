-- The person's own domain, on the release everyone sees (spec 029).
create table release_domains (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- One name leads to one site, whoever asks.
  name text not null unique check (char_length(name) <= 253),
  -- The name and, for a whole domain, its pair with or without « www ».
  names jsonb not null,
  zone text not null,
  -- Who answers for the domain, to say where the records are written.
  managed_by text,
  -- What must be written, and what was read last.
  records jsonb not null default '[]',
  state text not null default 'waiting' check (state in ('waiting', 'securing', 'set')),
  problem text,
  -- The host's own address, put back when the domain leaves.
  host_address text not null,
  checked_at timestamptz,
  created_at timestamptz not null default now()
);
create index release_domains_account on release_domains (account_id);
alter table release_domains enable row level security;
alter table release_domains force row level security;
create policy release_domains_own on release_domains for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());

-- A release that only changes the address: same code, same database.
alter table releases add column domain text;
