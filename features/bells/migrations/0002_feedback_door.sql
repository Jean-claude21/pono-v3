-- The bell an application rings when somebody gives feedback (spec 074). Made once per project: without
-- its bell, the person removed it, and it is not made again.
create table feedback_doors (
  project_id uuid primary key references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  bell_id uuid references bells (id) on delete set null on update cascade,
  created_at timestamptz not null default now()
);
create index feedback_doors_account on feedback_doors (account_id);
create index feedback_doors_bell on feedback_doors (bell_id);
alter table feedback_doors enable row level security;
alter table feedback_doors force row level security;
create policy feedback_doors_own on feedback_doors for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
