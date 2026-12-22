-- The captures a verdict rests on (spec 038c): only those the separate verifier cited, for the last
-- verification of a spec. A new verification replaces them, an abandoned spec loses them.
create table proofs (
  work_id uuid not null references works (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  spec_id uuid not null,
  n integer not null check (n > 0),
  mime text not null,
  bytes bytea not null check (octet_length(bytes) <= 1048576),
  created_at timestamptz not null default now(),
  primary key (work_id, n)
);
create index proofs_spec on proofs (spec_id);
create index proofs_account on proofs (account_id);
alter table proofs enable row level security;
alter table proofs force row level security;
create policy proofs_own on proofs for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
