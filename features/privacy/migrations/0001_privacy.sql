-- A copy of the person's data asked from the chat (spec 031): only the hash of the link's token,
-- usable once, for ten minutes.
create table data_links (
  token_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table data_links enable row level security;
alter table data_links force row level security;
create policy data_links_own on data_links for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());

-- The journal is kept twelve months, and goes with the account (spec 031): only Pono deletes lines.
create policy journal_system_delete on journal for delete using (pono_is_system());

-- The journal stays append-only (never updated, never truncated). Only Pono deletes, and only
-- what the policy allows: lines older than twelve months, or lines of an account that is gone.
create or replace function journal_refuse_change() returns trigger
  language plpgsql
  as $$
begin
  if tg_op = 'DELETE' and pono_is_system()
     and (old.at < now() - interval '12 months'
          or (old.account_id is not null
              and not exists (select 1 from accounts where id = old.account_id))) then
    return old;
  end if;
  raise exception 'journal is append-only' using errcode = 'P0001';
end $$;
