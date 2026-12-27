-- The person's own sign-in to an agent, made inside the project's sandbox (spec 063). Only that it
-- exists and when it ends: the credential never leaves the sandbox.
create table agent_sign_ins (
  project_id uuid not null references projects (id) on delete cascade,
  agent text not null check (agent in ('claude', 'codex')),
  account_id uuid not null references accounts (id) on delete cascade,
  signed_in_at timestamptz not null default now(),
  ends_at timestamptz,
  primary key (project_id, agent)
);
create index agent_sign_ins_account on agent_sign_ins (account_id);
alter table agent_sign_ins enable row level security;
alter table agent_sign_ins force row level security;
create policy agent_sign_ins_own on agent_sign_ins for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
