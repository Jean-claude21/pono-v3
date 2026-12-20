-- The calendar address of a project (spec 016): one per project, made by its owner. Only the hash of
-- the token is kept; the address is shown once. A new address replaces the old one, which goes silent.
create table calendars (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  token_hash text not null unique,
  locale text not null check (locale in ('fr', 'en')),
  created_at timestamptz not null default now()
);

alter table calendars enable row level security;
alter table calendars force row level security;

create policy calendars_own on calendars for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
