-- A project's databases on their way from Pono's account to the person's own (spec 030). The row lives
-- only while they are not all there; each one is reached through the account it is on.
create table database_moves (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  tool_id uuid not null references tool_accounts (id),
  place text not null,
  -- The databases already there, by the host's own ids.
  moved text[] not null default '{}',
  started_at timestamptz not null default now()
);
create index database_moves_account on database_moves (account_id);
create index database_moves_tool on database_moves (tool_id);
alter table database_moves enable row level security;
alter table database_moves force row level security;
create policy database_moves_own on database_moves for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
