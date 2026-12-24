-- The link to a copy of a project's database (spec 030): only the hash of its token, usable once,
-- for ten minutes.
create table copy_links (
  token_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  project_id uuid not null references projects (id) on delete cascade,
  stage text not null check (stage in ('staging', 'production')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index copy_links_account on copy_links (account_id);
create index copy_links_project on copy_links (project_id);
alter table copy_links enable row level security;
alter table copy_links force row level security;
create policy copy_links_own on copy_links for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
