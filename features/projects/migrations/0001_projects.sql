-- Projects and what was created for them, step by step (spec 005, D-015).

create table projects (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  idea text not null default '',
  state text not null default 'creating' check (state in ('creating', 'ready', 'failed')),
  failed_step text,
  failure text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, slug)
);
create index projects_account on projects (account_id);

-- One row per finished step; the connection address of a database is sealed, never readable here.
create table project_resources (
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  step text not null,
  external_id text,
  url text,
  detail text,
  sealed text,
  done_at timestamptz not null default now(),
  primary key (project_id, step)
);
create index project_resources_account on project_resources (account_id);

alter table projects enable row level security;
alter table projects force row level security;
alter table project_resources enable row level security;
alter table project_resources force row level security;

create policy projects_own on projects for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy project_resources_own on project_resources for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
