-- The person's own accounts at outside services (spec 038d): the key sealed by the vault, never read
-- back. Several accounts of the same tool are allowed.
create table tool_accounts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  kind text not null check (char_length(kind) <= 40),
  category text not null check (category in ('hosting', 'database', 'email')),
  label text not null check (char_length(label) between 1 and 60),
  address text check (char_length(address) <= 300),
  sealed text not null,
  identity text not null check (char_length(identity) <= 200),
  -- Where the account can put things: teams, servers, organisations, domains [{id, name}].
  places jsonb not null default '[]',
  problem text,
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (account_id, category, label)
);

-- What a project uses in each category.
create table project_tools (
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  category text not null check (category in ('hosting', 'database', 'email')),
  -- A tool in use is not removed: the project frees it first.
  tool_id uuid not null references tool_accounts (id),
  place text,
  -- E-mails: the sender, and the id of the sending key made for this project.
  sender text,
  issued_id text,
  chosen_at timestamptz not null default now(),
  primary key (project_id, category)
);
create index project_tools_account on project_tools (account_id);
create index project_tools_tool on project_tools (tool_id);

alter table tool_accounts enable row level security;
alter table tool_accounts force row level security;
alter table project_tools enable row level security;
alter table project_tools force row level security;
create policy tool_accounts_own on tool_accounts for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy project_tools_own on project_tools for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
