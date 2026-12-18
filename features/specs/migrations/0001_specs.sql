-- Specs, the unit of the pipe (spec 009, D-019): one branch, one pull request, one path.

create table specs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  number text not null check (number ~ '^[0-9]{3}$'),
  branch text not null,
  title text not null,
  request text not null,
  criteria jsonb not null default '[]',
  agent text not null check (agent in ('claude', 'codex')),
  state text not null check (
    state in ('proposed', 'validated', 'in_progress', 'to_review', 'on_staging', 'abandoned')
  ),
  -- Order in the project's queue (validated specs start in this order).
  position double precision not null,
  pr_number integer,
  pr_url text,
  -- Why the last step did not go through (a start or a merge refused), shown to the person.
  failure text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, branch)
);
create index specs_project on specs (project_id, state, position);
create index specs_account on specs (account_id);

-- The person's word at each gate, kept as given.
create table decisions (
  id uuid primary key default gen_random_uuid(),
  spec_id uuid not null references specs (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  gate text not null check (gate in ('validate', 'review', 'stuck', 'queued')),
  answer text not null check (answer in ('yes', 'change', 'abandon')),
  comment text,
  actor text not null,
  source text not null check (source in ('console', 'assistant')),
  at timestamptz not null default now()
);
create index decisions_spec on decisions (spec_id, at);
create index decisions_account on decisions (account_id);

create or replace function decisions_refuse_change() returns trigger
  language plpgsql
  as $$ begin raise exception 'decisions are append-only' using errcode = 'P0001'; end $$;
create trigger decisions_append_only before update on decisions
  for each row execute function decisions_refuse_change();

alter table specs enable row level security;
alter table specs force row level security;
alter table decisions enable row level security;
alter table decisions force row level security;
create policy specs_own on specs for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy decisions_own on decisions for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
