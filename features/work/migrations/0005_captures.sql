-- Captures of a work's application, one per step (a commit or a step the agent shared), spec 010.
create table captures (
  work_id uuid not null references works (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  key text not null,
  mime text not null,
  bytes bytea not null check (octet_length(bytes) <= 1048576),
  created_at timestamptz not null default now(),
  primary key (work_id, key)
);
create index captures_account on captures (account_id);
alter table captures enable row level security;
alter table captures force row level security;
create policy captures_own on captures for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
