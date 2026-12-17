-- Accounts, their sign-in identities and their sessions (spec 003, D-013).

create table accounts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  login text not null,
  name text,
  email text,
  role text not null default 'member' check (role in ('member', 'admin')),
  terms_version text,
  terms_accepted_at timestamptz
);

-- One account per (provider, subject): the provider's stable id, never the login, which can change.
create table identities (
  provider text not null,
  subject text not null,
  account_id uuid not null references accounts (id) on delete cascade,
  primary key (provider, subject)
);
create index identities_account on identities (account_id);

-- Only the SHA-256 of a session token is kept: a leaked table opens no session.
create table sessions (
  token_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_account on sessions (account_id);

-- A person may only record their acceptance of the terms; role, login and the rest are Pono's.
create or replace function accounts_guard() returns trigger
  language plpgsql
  as $$
begin
  if not pono_is_system() and (
    new.id is distinct from old.id or new.created_at is distinct from old.created_at
    or new.login is distinct from old.login or new.name is distinct from old.name
    or new.email is distinct from old.email or new.role is distinct from old.role
  ) then
    raise exception 'only the terms columns of an account can change in an account scope'
      using errcode = '42501';
  end if;
  return new;
end $$;
create trigger accounts_guard before update on accounts
  for each row execute function accounts_guard();

alter table accounts enable row level security;
alter table accounts force row level security;
alter table identities enable row level security;
alter table identities force row level security;
alter table sessions enable row level security;
alter table sessions force row level security;

create policy accounts_read on accounts for select
  using (pono_is_system() or id = pono_account_id());
create policy accounts_update on accounts for update
  using (pono_is_system() or id = pono_account_id())
  with check (pono_is_system() or id = pono_account_id());
create policy accounts_insert on accounts for insert with check (pono_is_system());
create policy accounts_delete on accounts for delete using (pono_is_system());

create policy identities_system on identities for all
  using (pono_is_system()) with check (pono_is_system());
create policy sessions_system on sessions for all
  using (pono_is_system()) with check (pono_is_system());
