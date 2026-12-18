-- The project's code and database per branch (spec 008, D-018).

-- The branch a work runs on, the commit it started from, and what became of its commits.
alter table works add column branch text;
alter table works add column base_sha text;
-- { state: delivering | pushed | refused | nothing | failed, sha, prNumber, prUrl, refusals[] }
alter table works add column delivery jsonb;

-- One database branch per code branch, in the project's staging database. Its address is sealed.
create table branch_databases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  branch text not null,
  external_id text not null,
  host text not null,
  sealed text not null,
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create unique index branch_databases_live on branch_databases (project_id, branch)
  where removed_at is null;
create index branch_databases_account on branch_databases (account_id);

alter table branch_databases enable row level security;
alter table branch_databases force row level security;
create policy branch_databases_own on branch_databases for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
