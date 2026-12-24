-- Several people on one project (spec 039). `account_id` is always the owner's.

-- An invitation: a link the owner sends themselves. Only the hash of its token; the row goes when
-- the link is used or cancelled.
create table project_invites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  role text not null check (role in ('reader', 'contributor')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index project_invites_project on project_invites (project_id);
create index project_invites_account on project_invites (account_id);

create table project_members (
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  member_id uuid not null references accounts (id) on delete cascade,
  role text not null check (role in ('reader', 'contributor')),
  joined_at timestamptz not null default now(),
  primary key (project_id, member_id),
  check (member_id <> account_id)
);
create index project_members_account on project_members (account_id);
create index project_members_member on project_members (member_id);

alter table project_invites enable row level security;
alter table project_invites force row level security;
create policy project_invites_own on project_invites for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());

alter table project_members enable row level security;
alter table project_members force row level security;
create policy project_members_own on project_members for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
-- A member sees that they are one, and may leave; never change their role.
create policy project_members_see on project_members for select
  using (member_id = pono_account_id());
create policy project_members_leave on project_members for delete
  using (member_id = pono_account_id());
