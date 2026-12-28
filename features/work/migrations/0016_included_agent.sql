-- The agent included with Pono, for a limited trial (spec 064).
alter table works drop constraint works_agent_check;
alter table works add constraint works_agent_check check (agent in ('claude', 'codex', 'opencode'));
alter table model_passes drop constraint model_passes_agent_check;
alter table model_passes add constraint model_passes_agent_check
  check (agent in ('claude', 'codex', 'opencode'));

-- What each sandbox spent of its person's trial, in micro-dollars. The line outlives the sandbox and
-- its project: a trial is given once. `seen` is the host's own meter for `period` at the last look;
-- `held` is what the sandbox may still spend now, zero outside a work.
create table included_usage (
  external_id text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  period text not null,
  seen bigint not null default 0,
  spent bigint not null default 0,
  held bigint not null default 0,
  updated_at timestamptz not null default now()
);
create index included_usage_account on included_usage (account_id);
alter table included_usage enable row level security;
alter table included_usage force row level security;
create policy included_usage_own on included_usage for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
