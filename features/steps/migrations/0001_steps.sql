-- How far each check of a project goes: off, warns, blocks (spec 050). No row: the defaults of the catalog.
create table step_settings (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  levels jsonb not null,
  updated_at timestamptz not null default now()
);
create index step_settings_account on step_settings (account_id);
alter table step_settings enable row level security;
alter table step_settings force row level security;
create policy step_settings_own on step_settings for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
