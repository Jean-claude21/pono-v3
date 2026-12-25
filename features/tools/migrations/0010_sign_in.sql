-- A server the person signed in at instead of giving a key (spec 048b): the site where they did it.
-- What is sealed then holds the tokens, renewed by Pono; null for a key.
alter table tool_accounts add column signed_in text;

-- A sign-in under way: ten minutes, used once, by the person who began it.
create table tool_sign_ins (
  state_hash text primary key,
  account_id uuid not null references accounts (id) on delete cascade,
  kind text not null,
  address text not null,
  label text not null default '',
  -- The account signed in at again; null for a new one.
  tool_id uuid references tool_accounts (id) on delete cascade,
  sealed text not null,
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index tool_sign_ins_account on tool_sign_ins (account_id);
create index tool_sign_ins_tool on tool_sign_ins (tool_id);
alter table tool_sign_ins enable row level security;
alter table tool_sign_ins force row level security;
create policy tool_sign_ins_own on tool_sign_ins for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
