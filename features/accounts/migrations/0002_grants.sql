-- What a provider lets Pono do for the person, sealed (spec 005, D-015): GitHub's user
-- authorization, used only to create repositories in the person's account.

create table account_grants (
  account_id uuid not null references accounts (id) on delete cascade,
  provider text not null,
  sealed text not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, provider)
);

alter table account_grants enable row level security;
alter table account_grants force row level security;

create policy account_grants_own on account_grants for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
