-- The visitors a project must hold at once, and the trials of its test release (spec 051).
create table load_settings (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  visitors int not null check (visitors between 1 and 100),
  updated_at timestamptz not null default now()
);
create index load_settings_account on load_settings (account_id);
create table load_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- Who asked: the person, or a new test release.
  source text not null check (source in ('person', 'release')),
  state text not null default 'running' check (state in ('running', 'done', 'failed')),
  failure text,
  -- What the person wanted held when it started.
  wanted int not null,
  held int,
  pages text[] not null default '{}',
  rungs jsonb not null default '[]',
  -- The spec Pono proposed for it.
  fix_spec uuid,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index load_runs_one on load_runs (project_id) where state = 'running';
create index load_runs_project on load_runs (project_id, created_at desc);
create index load_runs_account on load_runs (account_id);
alter table load_settings enable row level security;
alter table load_settings force row level security;
alter table load_runs enable row level security;
alter table load_runs force row level security;
create policy load_settings_own on load_settings for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy load_runs_own on load_runs for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
