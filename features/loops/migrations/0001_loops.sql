-- A loop is a phrase kept as data (spec 042): when a figure of the project moves, what Pono does.
create table loops (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  account_id uuid not null references accounts (id) on delete cascade,
  -- « source:key » of a measure, and how it named itself when the loop was written.
  measure text not null,
  named jsonb not null,
  test text not null check (test in ('below', 'above', 'falls', 'rises')),
  value double precision not null,
  days integer not null check (days in (7, 30)),
  -- What the person wants done, in their words; empty for « tell me ».
  ask text not null default '',
  level text not null check (level in ('signal', 'propose', 'build')),
  lang text not null check (lang in ('fr', 'en')),
  written_in text not null check (written_in in ('console', 'assistant')),
  paused boolean not null default false,
  -- The last daily reading: the figures, and what came of them.
  read_at timestamptz,
  now_value double precision,
  before_value double precision,
  result text check (result in ('quiet', 'met', 'unknown', 'small', 'early')),
  -- It speaks once: armed again when the figure comes back.
  armed boolean not null default true,
  fired_at timestamptz,
  -- It waits for the person since then (« tell me »), until they have seen it.
  waiting_since timestamptz,
  seen_at timestamptz,
  spec_id uuid references specs (id) on delete set null,
  created_at timestamptz not null default now()
);
create index loops_project on loops (project_id);
create index loops_account on loops (account_id);
create index loops_spec on loops (spec_id);

alter table loops enable row level security;
alter table loops force row level security;
create policy loops_own on loops for all
  using (pono_is_system() or account_id = pono_account_id())
  with check (pono_is_system() or account_id = pono_account_id());
