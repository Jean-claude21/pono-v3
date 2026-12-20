-- Each person's own methods (spec 015, D-027): the YAML as they agreed it, checked before it is kept.
-- Base methods are files of Pono, not rows.
create table methods (
  account_id uuid not null references accounts (id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  text text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (account_id, id)
);

alter table methods enable row level security;
alter table methods force row level security;

create policy methods_own on methods for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
