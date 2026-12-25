-- The person's default tool for each need (spec 046): every project they create takes them. The kind
-- may be chosen before its account is linked; an account taken away leaves the kind.
create table stack_tools (
  account_id uuid not null references accounts (id) on delete cascade,
  category text not null check (category ~ '^[a-z]{2,20}$'),
  kind text not null check (char_length(kind) between 1 and 40),
  tool_id uuid references tool_accounts (id) on delete set null,
  place text check (char_length(place) <= 200),
  sender text check (char_length(sender) <= 254),
  chosen_at timestamptz not null default now(),
  primary key (account_id, category)
);
create index stack_tools_tool on stack_tools (tool_id);

-- What a new project should have taken from it and could not, with the reason.
create table stack_misses (
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  category text not null check (category ~ '^[a-z]{2,20}$'),
  kind text not null,
  problem text not null check (char_length(problem) <= 60),
  primary key (project_id, category)
);
create index stack_misses_account on stack_misses (account_id);

alter table stack_tools enable row level security;
alter table stack_tools force row level security;
alter table stack_misses enable row level security;
alter table stack_misses force row level security;
create policy stack_tools_own on stack_tools for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy stack_misses_own on stack_misses for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
