-- Help from the people who run Pono (spec 040): opened by the owner, on one project, for a while.
-- One line per project: a new request takes the place of the one before.
create table project_help (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 2000),
  asked_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at timestamptz,
  answer text check (char_length(answer) between 1 and 4000),
  answered_at timestamptz,
  answered_by text
);
create index project_help_account on project_help (account_id);

alter table project_help enable row level security;
alter table project_help force row level security;
create policy project_help_own on project_help for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
