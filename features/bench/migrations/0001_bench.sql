-- The quality bench (spec 024): passes, one entry per reference, and the captures kept to compare.
create table bench_runs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts (id) on delete cascade,
  fingerprint text not null,
  state text not null default 'running' check (state in ('running', 'done')),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create table bench_entries (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references bench_runs (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  reference text not null,
  project_slug text not null,
  spec_id uuid,
  state text not null default 'building'
    check (state in ('building', 'judging', 'judged', 'unreadable', 'failed')),
  failure text,
  -- A / B as drawn for the judge: { "A": "new" | "previous", "B": … }.
  letters jsonb,
  scores jsonb,
  previous_scores jsonb,
  better text check (better in ('new', 'previous', 'same')),
  going_down boolean,
  created_at timestamptz not null default now(),
  judged_at timestamptz,
  unique (run_id, reference)
);

-- The captures the verifier took of an entry: the next pass compares with the last judged ones.
create table bench_captures (
  entry_id uuid not null references bench_entries (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  position integer not null,
  label text not null,
  mime text not null,
  data bytea not null,
  primary key (entry_id, position)
);

alter table bench_runs enable row level security;
alter table bench_runs force row level security;
alter table bench_entries enable row level security;
alter table bench_entries force row level security;
alter table bench_captures enable row level security;
alter table bench_captures force row level security;

create policy bench_runs_own on bench_runs for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy bench_entries_own on bench_entries for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
create policy bench_captures_own on bench_captures for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
