-- The secrets of a project's application (spec 021, D-034). The value is sealed by the vault and
-- never read back for the person: it is replaced or removed. 40 per project (checked by the
-- application).
create table app_secrets (
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  name text not null check (name ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  scope text not null check (scope in ('development', 'production')),
  sealed text not null,
  -- The service the application calls with it (api.example.com): opened in the sandbox's network
  -- list for development secrets only.
  host text check (host ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' and char_length(host) <= 253),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (project_id, name, scope)
);

-- A secret asked by the agent or the assistant, with its reason; closed when it is given.
create table secret_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  name text not null check (name ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  scope text not null check (scope in ('development', 'production')),
  reason text not null default '' check (char_length(reason) <= 300),
  host text check (host ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' and char_length(host) <= 253),
  source text not null check (source in ('agent', 'assistant')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index secret_requests_open on secret_requests (project_id, name, scope)
  where closed_at is null;

alter table app_secrets enable row level security;
alter table app_secrets force row level security;
alter table secret_requests enable row level security;
alter table secret_requests force row level security;

create policy app_secrets_own on app_secrets for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy secret_requests_own on secret_requests for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
