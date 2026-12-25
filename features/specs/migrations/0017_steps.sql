-- The checks a delivered spec still has to go through, in order, and what each session found (spec 050).
alter table specs add column steps_left text[] not null default '{}';
create table step_runs (
  id uuid primary key default gen_random_uuid(),
  spec_id uuid not null references specs (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  step text not null,
  work_id uuid,
  state text not null default 'running' check (state in ('running', 'done', 'unreadable', 'missed')),
  findings jsonb not null default '[]',
  audited boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index step_runs_spec on step_runs (spec_id, created_at desc);
create index step_runs_account on step_runs (account_id);
alter table step_runs enable row level security;
alter table step_runs force row level security;
create policy step_runs_own on step_runs for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
