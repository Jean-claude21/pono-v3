-- Every sandbox instance a project had (spec 013): its spend at the host stays tied to the project
-- after the sandbox is stopped (the sandbox row forgets its instance then).
create table sandbox_instances (
  external_id text primary key,
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index sandbox_instances_project on sandbox_instances (project_id);
alter table sandbox_instances enable row level security;
alter table sandbox_instances force row level security;
create policy sandbox_instances_own on sandbox_instances for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
-- The instances running when this table appears are kept too.
insert into sandbox_instances (external_id, project_id, account_id)
select external_id, project_id, account_id from sandboxes where external_id is not null
on conflict do nothing;
