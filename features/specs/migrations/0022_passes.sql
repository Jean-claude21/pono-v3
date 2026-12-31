-- The passes of the quality loop (spec 070): what stayed open after each build, since the person's
-- last word (`round`: how many words she had said). Taken up again, a pass replaces itself.
create table spec_passes (
  spec_id uuid not null references specs (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  round integer not null,
  n integer not null,
  points jsonb not null default '[]',
  weight integer not null,
  ended text not null check (ended in ('correct', 'done', 'stalled', 'limit')),
  created_at timestamptz not null default now(),
  primary key (spec_id, round, n)
);
create index spec_passes_account on spec_passes (account_id);
alter table spec_passes enable row level security;
alter table spec_passes force row level security;
create policy spec_passes_own on spec_passes for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
