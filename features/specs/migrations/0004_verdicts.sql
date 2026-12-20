-- Spec 018: the separate verifier's verdicts, one row per verification of a spec.
create table verdicts (
  id uuid primary key default gen_random_uuid(),
  spec_id uuid not null references specs (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  work_id uuid,
  state text not null default 'running' check (state in ('running', 'done', 'unreadable')),
  items jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index verdicts_spec on verdicts (spec_id, created_at desc);
alter table verdicts enable row level security;
alter table verdicts force row level security;
create policy verdicts_own on verdicts for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
