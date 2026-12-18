-- Agent connections and their last known quotas (spec 004, D-014).

create table agent_connections (
  account_id uuid not null references accounts (id) on delete cascade,
  agent text not null check (agent in ('claude', 'codex')),
  sealed text not null,
  connected_at timestamptz not null default now(),
  primary key (account_id, agent)
);

-- What the agent itself reported during a work (ACP), per window (e.g. five_hour, weekly).
create table agent_quotas (
  account_id uuid not null references accounts (id) on delete cascade,
  agent text not null check (agent in ('claude', 'codex')),
  quota_window text not null,
  used_percent numeric check (used_percent between 0 and 100),
  resets_at timestamptz,
  observed_at timestamptz not null default now(),
  primary key (account_id, agent, quota_window)
);

alter table agent_connections enable row level security;
alter table agent_connections force row level security;
alter table agent_quotas enable row level security;
alter table agent_quotas force row level security;

create policy agent_connections_own on agent_connections for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy agent_quotas_own on agent_quotas for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
