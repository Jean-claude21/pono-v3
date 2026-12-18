-- A project's sandbox and the model passes its agents hold (spec 006, D-016).

create table sandboxes (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  external_id text,
  state text not null check (state in ('preparing', 'running', 'paused', 'stopped', 'failed')),
  failure text,
  network text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sandboxes_account on sandboxes (account_id);

-- The agent holds a pass, never the person's token. Only its SHA-256 is kept.
create table model_passes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  agent text not null check (agent in ('claude', 'codex')),
  pass_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index model_passes_account on model_passes (account_id);
create index model_passes_project on model_passes (project_id) where revoked_at is null;

alter table sandboxes enable row level security;
alter table sandboxes force row level security;
alter table model_passes enable row level security;
alter table model_passes force row level security;

create policy sandboxes_own on sandboxes for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy model_passes_own on model_passes for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
