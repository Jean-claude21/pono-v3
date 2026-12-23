-- The releases of a project (spec 025). One site per stage, at the person's own host; what was made
-- there is kept step by step, so that starting again after a failure never makes it twice.
create table release_sites (
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  stage text not null check (stage in ('staging', 'production')),
  tool_id uuid not null references tool_accounts (id) on delete cascade,
  -- The key that reads the repository: its id at the host, its public half, its id at the code host.
  key_id text,
  key_public text,
  code_key_id text,
  external_id text,
  address text,
  -- What signs the host's notices, sealed by the vault.
  notice_sealed text,
  -- The names of the variables written there: one that leaves the project leaves the host too.
  names jsonb not null default '[]',
  -- The spec that adds the files the host needs.
  prepare_spec uuid,
  created_at timestamptz not null default now(),
  primary key (project_id, stage)
);
create index release_sites_account on release_sites (account_id);

create table releases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  stage text not null check (stage in ('staging', 'production')),
  state text not null default 'starting'
    check (state in ('starting', 'building', 'checking', 'live', 'failed', 'replaced')),
  deploy_id text,
  commit_sha text,
  -- The specs accepted when it started.
  spec_ids uuid[] not null default '{}',
  source text not null check (source in ('console', 'assistant', 'spec')),
  failure text,
  detail text,
  fix_spec uuid,
  image bytea,
  image_mime text,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create index releases_project on releases (project_id, stage, created_at desc);
create index releases_account on releases (account_id);

alter table release_sites enable row level security;
alter table release_sites force row level security;
alter table releases enable row level security;
alter table releases force row level security;
create policy release_sites_own on release_sites for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy releases_own on releases for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
