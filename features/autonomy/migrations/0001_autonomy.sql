-- How far Pono goes without the person on a project (spec 035). No row: the defaults of the domain.
create table autonomy_settings (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  settings jsonb not null,
  updated_at timestamptz not null default now()
);
create index autonomy_settings_account on autonomy_settings (account_id);
alter table autonomy_settings enable row level security;
alter table autonomy_settings force row level security;
create policy autonomy_settings_own on autonomy_settings for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
