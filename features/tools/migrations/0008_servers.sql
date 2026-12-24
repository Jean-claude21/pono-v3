-- Any MCP server the person links (spec 048): what it said it can do when it was last tried, each
-- gesture ranked by Pono [{name, title, description, inputSchema, kind}]; null for other tools.
alter table tool_accounts add column gestures jsonb;

-- The servers a project's agent may use, several at once, and what is allowed there.
create table project_servers (
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- A server in use is not removed: the project frees it first.
  tool_id uuid not null references tool_accounts (id),
  -- {"read": "open", "write": "ask", "delete": "closed"}
  rules jsonb not null,
  -- The gestures the person set one by one: {"create_issue": "open"}.
  exceptions jsonb not null default '{}',
  opened_at timestamptz not null default now(),
  primary key (project_id, tool_id)
);
create index project_servers_account on project_servers (account_id);
create index project_servers_tool on project_servers (tool_id);

-- What the agent asked to do there. The person's « yes » is for these exact values, once.
create table tool_asks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  tool_id uuid references tool_accounts (id) on delete set null,
  -- The person's name for the server, kept once it is gone.
  server text not null,
  gesture text not null check (char_length(gesture) <= 128),
  kind text not null check (kind in ('read', 'write', 'delete')),
  arguments jsonb not null,
  fingerprint text not null,
  reason text not null default '' check (char_length(reason) <= 500),
  state text not null default 'waiting'
    check (state in ('waiting', 'running', 'done', 'failed', 'unknown', 'refused')),
  answer text,
  asked_at timestamptz not null default now(),
  decided_at timestamptz,
  -- When the agent read the outcome; the same call after that is a new one.
  told_at timestamptz
);
create unique index tool_asks_once on tool_asks (project_id, tool_id, gesture, fingerprint)
  where told_at is null;
create index tool_asks_project on tool_asks (project_id, asked_at);
create index tool_asks_account on tool_asks (account_id) where state = 'waiting';
create index tool_asks_tool on tool_asks (tool_id);

alter table project_servers enable row level security;
alter table project_servers force row level security;
alter table tool_asks enable row level security;
alter table tool_asks force row level security;
create policy project_servers_own on project_servers for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy tool_asks_own on tool_asks for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
