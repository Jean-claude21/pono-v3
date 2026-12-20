-- Ready feature « accounts »: people, their sessions and their password resets.
create table accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  -- The terms accepted at sign-up: their version (site.legalUpdated) and when.
  terms_version text not null,
  terms_accepted_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Only the SHA-256 of a session token is kept: a copy of this table opens no session.
create table account_sessions (
  token_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  expires_at timestamptz not null
);

create table password_resets (
  token_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);
