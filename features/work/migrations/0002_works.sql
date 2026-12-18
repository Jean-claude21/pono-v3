-- Works: one attempt of an agent on a request, and its feed (spec 007, D-017).

-- The bridge of the project's sandbox: its public address and its key, sealed by the vault.
alter table sandboxes add column bridge_url text;
alter table sandboxes add column bridge_sealed text;

create table works (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  agent text not null check (agent in ('claude', 'codex')),
  request text not null,
  state text not null check (
    state in ('starting', 'running', 'done', 'stopped', 'interrupted', 'waiting_quota', 'failed')
  ),
  failure text,
  stop_reason text,
  summary text,
  session_id text,
  -- The bridge's line numbers: where this work began and the last one kept (resume point).
  base_seq bigint not null default 0,
  last_seq bigint not null default 0,
  prompt_rpc_id bigint,
  resets_at timestamptz,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index works_project on works (project_id, created_at desc);
create index works_account on works (account_id);
create index works_live on works (state) where state in ('starting', 'running');
-- One live work per project.
create unique index works_one_live on works (project_id) where state in ('starting', 'running');

create table work_events (
  work_id uuid not null references works (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  seq bigint not null,
  at timestamptz not null default now(),
  item jsonb not null,
  primary key (work_id, seq)
);
create index work_events_account on work_events (account_id);

-- The feed is kept as it happened: a line is never changed (it goes only with its work).
create or replace function work_events_refuse_change() returns trigger
  language plpgsql
  as $$ begin raise exception 'work events are append-only' using errcode = 'P0001'; end $$;
create trigger work_events_append_only before update on work_events
  for each row execute function work_events_refuse_change();

alter table works enable row level security;
alter table works force row level security;
alter table work_events enable row level security;
alter table work_events force row level security;

create policy works_own on works for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy work_events_own on work_events for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
