-- The review of a spec once on staging (spec 019): written by a separate session of the person's
-- agent, kept with the spec. It may propose the next spec, which waits for the person's « yes ».
create table reviews (
  id uuid primary key default gen_random_uuid(),
  spec_id uuid not null references specs (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  work_id uuid,
  state text not null default 'running' check (state in ('running', 'done', 'unreadable')),
  summary text,
  lessons jsonb not null default '[]',
  plan_changes jsonb not null default '[]',
  next_spec_id uuid references specs (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_spec on reviews (spec_id, created_at);

alter table reviews enable row level security;
alter table reviews force row level security;

create policy reviews_own on reviews for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());

-- Who proposed a spec: the person, or the review of the spec before it.
alter table specs add column proposed_by text not null default 'person'
  check (proposed_by in ('person', 'review'));
